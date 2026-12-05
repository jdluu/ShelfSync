pub mod credentials;
pub mod offline;
pub mod opds;
pub mod saved_catalogs;

/// IPC contract: every payload the frontend sends (recorded in
/// `test/fixtures/ipc/command_args.json`, which the Vitest suite checks the
/// clients against) must deserialize into the command's arguments. Tauri
/// expects camelCase keys unless a command opts into snake_case, and a
/// mismatch only shows up at runtime as "missing required key".
#[cfg(test)]
mod ipc_argument_tests {
    use serde_json::{Map, Value};
    use tauri::ipc::{CallbackFn, InvokeBody};
    use tauri::test::{get_ipc_response, mock_builder, mock_context, noop_assets, INVOKE_KEY};
    use tauri::webview::InvokeRequest;
    use tauri::WebviewWindowBuilder;

    const FIXTURE: &str = include_str!("../../test/fixtures/ipc/command_args.json");

    fn request(cmd: &str, args: Value) -> InvokeRequest {
        InvokeRequest {
            cmd: cmd.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: if cfg!(any(windows, target_os = "android")) {
                "http://tauri.localhost"
            } else {
                "tauri://localhost"
            }
            .parse()
            .unwrap(),
            body: InvokeBody::Json(args),
            headers: Default::default(),
            invoke_key: INVOKE_KEY.to_string(),
        }
    }

    #[test]
    fn every_frontend_payload_reaches_its_command() {
        let content = tempfile::tempdir().unwrap();
        let app = mock_builder()
            .manage(super::offline::OfflineLibraryState::new(
                content.path().to_path_buf(),
            ))
            .invoke_handler(tauri::generate_handler![
                super::opds::catalog::fetch_opds_catalog,
                super::opds::catalog::resolve_opds_search,
                super::opds::download::download_opds_publication,
                super::opds::download::opds_cancel_download,
                super::offline::refresh_offline_library,
                super::offline::delete_offline_content,
                super::offline::open_offline_content,
                super::offline::check_download_space,
            ])
            .build(mock_context(noop_assets()))
            .unwrap();
        let webview = WebviewWindowBuilder::new(&app, "main", Default::default())
            .build()
            .unwrap();

        let payloads: Map<String, Value> = serde_json::from_str(FIXTURE).unwrap();
        assert!(!payloads.is_empty());
        for (command, args) in payloads {
            // Commands may still fail on purpose (an invalid URL, a store that
            // has not opened); only argument decoding errors break the contract.
            if let Err(error) = get_ipc_response(&webview, request(&command, args)) {
                let message = error.to_string();
                assert!(
                    !message.contains("missing required key") && !message.contains("invalid args"),
                    "{command} rejected the frontend payload: {message}"
                );
            }
        }
    }
}
