//! OPDS search: a catalog advertises search with a `rel="search"` link that is
//! either a URL template containing `{searchTerms}` or an OpenSearch
//! description document holding such templates. Both resolve to the URL of an
//! ordinary OPDS feed of results.

use crate::opds::errors::OpdsTransportError;
use crate::opds::OpdsClient;
use quick_xml::events::Event;
use quick_xml::Reader;
use url::Url;

const OPENSEARCH_DESCRIPTION: &str = "application/opensearchdescription+xml";

/// Picks the template of the OpenSearch `<Url>` that returns an OPDS feed.
/// Templates for HTML result pages are ignored: ShelfSync cannot browse them.
pub fn parse_opensearch_template(xml: &str) -> Option<String> {
    let mut reader = Reader::from_str(xml);
    let mut buf = Vec::new();
    let mut fallback = None;

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) | Ok(Event::Empty(e)) => {
                if e.local_name().as_ref().eq_ignore_ascii_case(b"url") {
                    let mut template = None;
                    let mut media_type = String::new();
                    for attr in e.attributes().flatten() {
                        let raw = std::str::from_utf8(attr.value.as_ref()).unwrap_or("");
                        let value = quick_xml::escape::unescape(raw)
                            .map(|v| v.into_owned())
                            .unwrap_or_default();
                        match attr.key.local_name().as_ref() {
                            b"template" => template = Some(value),
                            b"type" => media_type = value.to_ascii_lowercase(),
                            _ => {}
                        }
                    }
                    if let Some(template) = template {
                        if media_type.contains("profile=opds-catalog")
                            || media_type.contains("opds+json")
                        {
                            return Some(template);
                        }
                        if media_type.starts_with("application/atom+xml") && fallback.is_none() {
                            fallback = Some(template);
                        }
                    }
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }

    fallback
}

/// Fills an OpenSearch template. `{searchTerms}` takes the query; paging
/// parameters start at the first page; optional parameters are left empty.
pub fn fill_template(template: &str, query: &str) -> String {
    // `Url::join` percent-encodes braces in paths, so accept both spellings.
    let template = template
        .replace("%7B", "{")
        .replace("%7b", "{")
        .replace("%7D", "}")
        .replace("%7d", "}");
    let encoded: String = url::form_urlencoded::byte_serialize(query.as_bytes()).collect();

    let mut out = String::with_capacity(template.len());
    let mut rest = template.as_str();
    while let Some(start) = rest.find('{') {
        out.push_str(&rest[..start]);
        let Some(len) = rest[start..].find('}') else {
            out.push_str(&rest[start..]);
            rest = "";
            break;
        };
        let name = rest[start + 1..start + len].trim_end_matches('?');
        match name {
            "searchTerms" => out.push_str(&encoded),
            "startPage" | "startIndex" => out.push('1'),
            _ => {}
        }
        rest = &rest[start + len + 1..];
    }
    out.push_str(rest);
    out
}

fn is_template(href: &str) -> bool {
    href.contains("{searchTerms")
        || href.contains("%7BsearchTerms")
        || href.contains("%7bsearchTerms")
}

/// Turns a catalog's search link and a query into the URL of the results
/// feed. Fetches the OpenSearch description when the link points at one; the
/// client refuses other origins, so credentials stay on the catalog's host.
pub async fn resolve_search_url(
    client: &OpdsClient,
    search_href: &str,
    search_type: Option<&str>,
    query: &str,
) -> Result<String, OpdsTransportError> {
    let query = query.trim();
    if query.is_empty() {
        return Err(OpdsTransportError::InvalidUrl(
            "Enter something to search for".to_string(),
        ));
    }

    let (base, template) = if is_template(search_href)
        && !search_type.is_some_and(|t| t.starts_with(OPENSEARCH_DESCRIPTION))
    {
        let base = Url::parse(search_href)
            .map_err(|_| OpdsTransportError::InvalidUrl("Invalid search link".to_string()))?;
        (base, search_href.to_string())
    } else {
        let (base, body) = client.fetch_document(search_href).await?;
        let template =
            parse_opensearch_template(&body).ok_or(OpdsTransportError::SearchUnavailable)?;
        (base, template)
    };

    base.join(&fill_template(&template, query))
        .map(|url| url.to_string())
        .map_err(|_| OpdsTransportError::InvalidUrl("Invalid search template".to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::opds::CatalogConfig;
    use axum::{http::StatusCode, routing::get, Router};
    use axum_test::TestServer;

    const DESCRIPTION: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">
  <ShortName>Books</ShortName>
  <Url type="text/html" template="/web/search?q={searchTerms}"/>
  <Url type="application/atom+xml;profile=opds-catalog;kind=acquisition"
       template="/opds/search?q={searchTerms}&amp;page={startPage?}&amp;lang={language?}"/>
</OpenSearchDescription>"#;

    #[test]
    fn prefers_the_opds_template_over_html() {
        assert_eq!(
            parse_opensearch_template(DESCRIPTION).as_deref(),
            Some("/opds/search?q={searchTerms}&page={startPage?}&lang={language?}")
        );
    }

    #[test]
    fn falls_back_to_a_plain_atom_template() {
        let xml = r#"<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">
  <Url type="application/atom+xml" template="/search/{searchTerms}"/>
</OpenSearchDescription>"#;
        assert_eq!(
            parse_opensearch_template(xml).as_deref(),
            Some("/search/{searchTerms}")
        );
    }

    #[test]
    fn a_description_with_only_html_search_has_no_template() {
        let xml = r#"<OpenSearchDescription><Url type="text/html" template="/s?q={searchTerms}"/></OpenSearchDescription>"#;
        assert_eq!(parse_opensearch_template(xml), None);
    }

    #[test]
    fn fills_the_query_and_clears_optional_parameters() {
        assert_eq!(
            fill_template(
                "/opds/search?q={searchTerms}&page={startPage?}&lang={language?}",
                "le guin & co"
            ),
            "/opds/search?q=le+guin+%26+co&page=1&lang="
        );
    }

    #[test]
    fn fills_a_template_whose_braces_were_percent_encoded() {
        assert_eq!(
            fill_template("https://h/opds/search/%7BsearchTerms%7D", "dune"),
            "https://h/opds/search/dune"
        );
    }

    fn client_for(server: &TestServer) -> OpdsClient {
        let url = server.server_url("/opds").unwrap();
        let config = CatalogConfig::new("opds", url, "u".to_string(), "p".to_string()).unwrap();
        OpdsClient::new(config).unwrap()
    }

    #[tokio::test]
    async fn resolves_a_search_through_an_opensearch_description() {
        let app = Router::new().route(
            "/opds/search.xml",
            get(|| async { (StatusCode::OK, DESCRIPTION) }),
        );
        let server = TestServer::builder().http_transport().build(app);
        let client = client_for(&server);
        let href = server.server_url("/opds/search.xml").unwrap().to_string();

        let url = resolve_search_url(&client, &href, Some(OPENSEARCH_DESCRIPTION), "dune")
            .await
            .unwrap();

        let expected = server.server_url("/opds/search").unwrap();
        assert_eq!(url, format!("{expected}?q=dune&page=1&lang="));
    }

    #[tokio::test]
    async fn fills_a_template_link_without_fetching() {
        let server = TestServer::builder().http_transport().build(Router::new());
        let client = client_for(&server);
        let href = server.server_url("/opds/search").unwrap().to_string() + "?q={searchTerms}";

        let url = resolve_search_url(&client, &href, Some("application/atom+xml"), "dune")
            .await
            .unwrap();

        assert!(url.ends_with("/opds/search?q=dune"), "{url}");
    }

    #[tokio::test]
    async fn refuses_a_description_on_another_origin() {
        let server = TestServer::builder().http_transport().build(Router::new());
        let client = client_for(&server);

        let result = resolve_search_url(
            &client,
            "https://elsewhere.example/search.xml",
            Some(OPENSEARCH_DESCRIPTION),
            "dune",
        )
        .await;

        assert!(matches!(result, Err(OpdsTransportError::InvalidRedirect)));
    }

    #[tokio::test]
    async fn an_empty_query_is_rejected() {
        let server = TestServer::builder().http_transport().build(Router::new());
        let client = client_for(&server);

        let result = resolve_search_url(&client, "/s?q={searchTerms}", None, "   ").await;

        assert!(result.is_err());
    }
}
