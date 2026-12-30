#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(windows)]
mod offline;

use tauri::webview::{Color, NewWindowResponse};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_window_state::StateFlags;

/// A janela mostra a versão publicada, que o sw.js guarda para funcionar sem
/// internet. Na primeira vez sem internet serve a cópia que vem no instalador
/// (offline.rs). Assim, o Windows e o telemóvel atualizam-se da mesma maneira.
/// Mudar este endereço faz perder o acesso às notas já guardadas.
const APP: &str = "https://ultracraftpt1-dotcom.github.io/post-its/";

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .setup(|app| {
            let _window = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(APP.parse()?))
                .title("Post-its")
                .inner_size(1100.0, 760.0)
                .min_inner_size(380.0, 520.0)
                .prevent_overflow()
                .center()
                .background_color(Color(0xf3, 0xf3, 0xf4, 0xff))
                .disable_drag_drop_handler()
                .on_navigation(|url| url.as_str().starts_with(APP) || url.scheme() == "blob")
                .on_new_window(|_, _| NewWindowResponse::Deny)
                .build()?;
            #[cfg(windows)]
            offline::enable(&_window, app.path().resource_dir()?.join("site"))?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("não foi possível abrir a app");
}
