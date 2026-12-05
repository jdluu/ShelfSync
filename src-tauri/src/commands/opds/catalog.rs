use crate::error::AppError;
use crate::opds::{resolve_search_url, Catalog, CatalogConfig, ClientPagination, OpdsClient};
use tauri::command;
use url::Url;

/// Validates the catalog URL the user entered and builds a client for it.
fn catalog_client(url: &str, username: String, password: String) -> Result<OpdsClient, AppError> {
    let parsed_url = Url::parse(url)
        .map_err(|_| AppError::OpdsTransport("Invalid URL: unable to parse".to_string()))?;

    if parsed_url.scheme() != "http" && parsed_url.scheme() != "https" {
        return Err(AppError::OpdsTransport(
            "Invalid URL: only HTTP and HTTPS schemes are allowed".to_string(),
        ));
    }

    if !parsed_url.username().is_empty() {
        return Err(AppError::OpdsTransport(
            "Invalid URL: credentials must not be embedded in URL".to_string(),
        ));
    }

    let config = CatalogConfig::new("opds", parsed_url, username, password)?;
    Ok(OpdsClient::new(config)?)
}

#[command(rename_all = "snake_case")]
pub async fn fetch_opds_catalog(
    url: String,
    username: String,
    password: String,
    page: Option<u32>,
    page_size: Option<u32>,
    feed_url: Option<String>,
) -> Result<Catalog, AppError> {
    let client = catalog_client(&url, username, password)?;

    // A feed reached by following a link (navigation, next/previous, search).
    // `fetch_feed` refuses other origins, so the catalog's credentials are
    // never sent to a host the user did not connect to.
    if let Some(feed_url) = feed_url {
        return Ok(client.fetch_feed(&feed_url).await?);
    }

    if page.is_none() && page_size.is_none() {
        let catalog = client.fetch_catalog().await?;
        Ok(catalog)
    } else {
        let page = page.unwrap_or(1).max(1);
        let page_size = page_size.unwrap_or(50).clamp(1, 100);

        let pagination = ClientPagination::new(page, page_size);

        let catalog = client.fetch_page(Some(pagination)).await?;

        Ok(catalog)
    }
}

/// Resolves the catalog's search link and a query to the URL of the results
/// feed, which the frontend then opens like any other feed.
#[command(rename_all = "snake_case")]
pub async fn resolve_opds_search(
    url: String,
    username: String,
    password: String,
    search_href: String,
    search_type: Option<String>,
    query: String,
) -> Result<String, AppError> {
    let client = catalog_client(&url, username, password)?;
    Ok(resolve_search_url(&client, &search_href, search_type.as_deref(), &query).await?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{http::StatusCode, routing::get, Router};
    use axum_test::TestServer;

    fn make_opds_feed() -> &'static str {
        r#"<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>OPDS Catalog</title>
  <updated>2024-01-15T10:30:00Z</updated>
  <author>
    <name>OPDS Server</name>
  </author>
  <link href="/opds" rel="self" type="application/atom+xml"/>
  <entry>
    <id>book-1</id>
    <title>Test Book</title>
    <author>Test Author</author>
    <id scheme="isbn">978-0000000001</id>
    <link href="/download/book-1.epub" rel="acquisition" type="application/epub+zip"/>
  </entry>
</feed>"#
    }

    #[tokio::test]
    async fn test_fetch_opds_catalog_success() {
        let feed = make_opds_feed();
        let app = Router::new()
            .route(
                "/opds",
                get(move || async { (StatusCode::OK, feed.to_string()) }),
            )
            .route(
                "/opds/",
                get(move || async { (StatusCode::OK, feed.to_string()) }),
            );
        let server = TestServer::builder().http_transport().build(app);
        let url = server.server_url("/opds").unwrap();

        let result = fetch_opds_catalog(
            url.to_string(),
            "testuser".to_string(),
            "testpass".to_string(),
            None,
            None,
            None,
        )
        .await;

        assert!(result.is_ok());
        let catalog = result.unwrap();
        assert_eq!(catalog.title, "OPDS Catalog");
        assert_eq!(catalog.publications.len(), 1);
        assert_eq!(catalog.publications[0].title, "Test Book");
    }

    #[tokio::test]
    async fn follows_a_feed_link_on_the_catalog_origin() {
        let app = Router::new()
            .route("/opds", get(|| async { (StatusCode::OK, make_opds_feed()) }))
            .route(
                "/opds/new",
                get(|| async {
                    (
                        StatusCode::OK,
                        r#"<feed xmlns="http://www.w3.org/2005/Atom"><title>New Releases</title></feed>"#,
                    )
                }),
            );
        let server = TestServer::builder().http_transport().build(app);
        let root = server.server_url("/opds").unwrap();
        let feed = server.server_url("/opds/new").unwrap();

        let catalog = fetch_opds_catalog(
            root.to_string(),
            String::new(),
            String::new(),
            None,
            None,
            Some(feed.to_string()),
        )
        .await
        .unwrap();
        assert_eq!(catalog.title, "New Releases");
    }

    #[tokio::test]
    async fn refuses_a_feed_link_on_another_origin() {
        let result = fetch_opds_catalog(
            "https://books.example.com/opds".to_string(),
            "alice".to_string(),
            "secret".to_string(),
            None,
            None,
            Some("https://elsewhere.example.net/opds".to_string()),
        )
        .await;
        assert!(result.is_err());
    }

    #[tokio::test]
    async fn test_fetch_opds_catalog_invalid_url_scheme() {
        let result = fetch_opds_catalog(
            "ftp://example.com/opds".to_string(),
            "user".to_string(),
            "pass".to_string(),
            None,
            None,
            None,
        )
        .await;
        assert!(result.is_err());
        let err = result.unwrap_err();
        if let AppError::OpdsTransport(msg) = err {
            assert!(msg.contains("HTTP") || msg.contains("HTTP and HTTPS"));
        } else {
            panic!("Expected OpdsTransport error");
        }
    }

    #[tokio::test]
    async fn test_fetch_opds_catalog_credentials_in_url() {
        let result = fetch_opds_catalog(
            "https://user:pass@example.com/opds".to_string(),
            "user".to_string(),
            "pass".to_string(),
            None,
            None,
            None,
        )
        .await;

        assert!(result.is_err());
        let err = result.unwrap_err();
        if let AppError::OpdsTransport(msg) = err {
            assert!(msg.contains("credentials must not be embedded"));
        } else {
            panic!("Expected OpdsTransport error");
        }
    }

    #[tokio::test]
    async fn test_fetch_opds_catalog_pagination_clamps_page_size() {
        let feed = make_opds_feed();
        let app = Router::new().route(
            "/opds",
            get(move || async { (StatusCode::OK, feed.to_string()) }),
        );
        let server = TestServer::builder().http_transport().build(app);
        let url = server.server_url("/opds").unwrap();

        let result = fetch_opds_catalog(
            url.to_string(),
            "user".to_string(),
            "pass".to_string(),
            Some(0),
            Some(200),
            None,
        )
        .await;

        assert!(result.is_ok());
    }

    #[tokio::test]
    async fn test_fetch_opds_catalog_authentication_failure() {
        let app = Router::new().route("/opds", get(|| async { (StatusCode::UNAUTHORIZED, "") }));
        let server = TestServer::builder().http_transport().build(app);
        let url = server.server_url("/opds").unwrap();

        let result = fetch_opds_catalog(
            url.to_string(),
            "baduser".to_string(),
            "badpass".to_string(),
            None,
            None,
            None,
        )
        .await;

        assert!(result.is_err());
    }

    #[tokio::test]
    async fn test_fetch_opds_catalog_not_found() {
        let app = Router::new().route("/opds", get(|| async { (StatusCode::NOT_FOUND, "") }));
        let server = TestServer::builder().http_transport().build(app);
        let url = server.server_url("/opds").unwrap();

        let result = fetch_opds_catalog(
            url.to_string(),
            "user".to_string(),
            "pass".to_string(),
            None,
            None,
            None,
        )
        .await;

        assert!(result.is_err());
    }

    #[tokio::test]
    async fn test_fetch_opds_catalog_routes_root_vs_paginated() {
        use axum::extract::Query;
        use serde::Deserialize;

        #[derive(Debug, Deserialize)]
        struct PaginationQuery {
            page: Option<u32>,
            size: Option<u32>,
        }

        async fn handle_opds(
            Query(query): Query<PaginationQuery>,
        ) -> (axum::http::StatusCode, String) {
            if query.page.is_some() || query.size.is_some() {
                (
                    StatusCode::OK,
                    r#"<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>PaginatedFeed</title>
</feed>"#
                        .to_string(),
                )
            } else {
                (
                    StatusCode::OK,
                    r#"<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>OPDS Catalog</title>
</feed>"#
                        .to_string(),
                )
            }
        }

        let app = Router::new()
            .route("/opds", get(handle_opds))
            .route("/opds/", get(handle_opds));
        let server = TestServer::builder().http_transport().build(app);
        let url = server.server_url("/opds").unwrap();

        let result = fetch_opds_catalog(
            url.to_string(),
            "user".to_string(),
            "pass".to_string(),
            Some(2),
            None,
            None,
        )
        .await;

        assert!(result.is_ok());
        let catalog = result.unwrap();
        assert_eq!(catalog.title, "PaginatedFeed");
    }

    #[tokio::test]
    async fn test_fetch_opds_catalog_uses_root_url_when_no_pagination() {
        use axum::extract::Query;
        use serde::Deserialize;

        #[derive(Debug, Deserialize)]
        struct PaginationQuery {
            _page: Option<u32>,
            _size: Option<u32>,
        }

        async fn handle_root(_query: Query<PaginationQuery>) -> (axum::http::StatusCode, String) {
            (
                StatusCode::OK,
                r#"<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>OPDS Catalog</title>
</feed>"#
                    .to_string(),
            )
        }

        let app = Router::new()
            .route("/opds", get(handle_root))
            .route("/opds/", get(handle_root));
        let server = TestServer::builder().http_transport().build(app);
        let url = server.server_url("/opds").unwrap();

        let result = fetch_opds_catalog(
            url.to_string(),
            "user".to_string(),
            "pass".to_string(),
            None,
            None,
            None,
        )
        .await;

        assert!(result.is_ok());
        let catalog = result.unwrap();
        assert_eq!(catalog.title, "OPDS Catalog");
    }
}
