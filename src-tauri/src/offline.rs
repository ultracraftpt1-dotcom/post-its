use std::cell::Cell;
use std::path::PathBuf;
use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2_3, COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY_CORS,
};
use webview2_com::NavigationCompletedEventHandler;
use windows_core::{Interface, BOOL, HSTRING};

const HOST: &str = "ultracraftpt1-dotcom.github.io";

/// Se a página não abrir (sem internet e sem nada guardado pelo sw.js), mostra
/// a cópia que veio no instalador. Fica no mesmo endereço, para as notas serem
/// as mesmas quando houver internet.
pub fn enable(window: &tauri::WebviewWindow, site: PathBuf) -> tauri::Result<()> {
    // O WebView2 não aceita caminhos começados por \\?\.
    let site = site.to_string_lossy().trim_start_matches(r"\\?\").to_string();
    window.with_webview(move |webview| unsafe {
        let _ = (|| -> windows_core::Result<()> {
            let page = webview.controller().CoreWebView2()?;
            page.Settings()?.SetIsBuiltInErrorPageEnabled(false)?;
            let used = Cell::new(false);
            let handler = NavigationCompletedEventHandler::create(Box::new(move |page, args| {
                let (Some(page), Some(args)) = (page, args) else { return Ok(()) };
                let mut ok = BOOL::default();
                args.IsSuccess(&mut ok)?;
                if ok.as_bool() || used.replace(true) {
                    return Ok(());
                }
                page.cast::<ICoreWebView2_3>()?.SetVirtualHostNameToFolderMapping(
                    &HSTRING::from(HOST),
                    &HSTRING::from(&site),
                    COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY_CORS,
                )?;
                page.Navigate(&HSTRING::from(format!("https://{HOST}/post-its/index.html")))
            }));
            page.add_NavigationCompleted(&handler, &mut 0)
        })();
    })
}
