use std::{
    cell::Cell,
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
use webview2_com::{
    Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_PROCESS_FAILED_KIND, COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED,
        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED,
    },
    ProcessFailedEventHandler,
};

const LAST_RESTART: &str = "CIRCUIT_LAB_WEBVIEW_RECOVERY_TIMESTAMP";
const RESTART_INTERVAL: u64 = 30;
const RELOAD_INTERVAL: Duration = Duration::from_secs(10);

fn restart(app: AppHandle) {
    std::thread::spawn(move || {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();
        let recent_restart = std::env::var(LAST_RESTART)
            .ok()
            .and_then(|value| value.parse::<u64>().ok())
            .is_some_and(|then| now.saturating_sub(then) < RESTART_INTERVAL);
        if recent_restart {
            app.dialog()
                .message("WebView2 连续异常退出。若启用了帧率或显卡监控叠加层，请关闭叠加层后重新打开电路实验室。")
                .title("电路实验室渲染失败")
                .blocking_show();
            app.exit(1);
        } else {
            std::env::set_var(LAST_RESTART, now.to_string());
            app.request_restart();
        }
    });
}

pub fn install(window: &WebviewWindow) -> tauri::Result<()> {
    let app = window.app_handle().clone();
    window.with_webview(move |webview| {
        let Ok(core) = (unsafe { webview.controller().CoreWebView2() }) else {
            return;
        };
        let last_reload = Cell::new(None::<Instant>);
        let restarting = AtomicBool::new(false);
        let handler = ProcessFailedEventHandler::create(Box::new(move |sender, args| {
            let Some(args) = args else { return Ok(()) };
            let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
            unsafe {
                args.ProcessFailedKind(&mut kind)?;
            }

            if restarting.load(Ordering::Relaxed) {
                return Ok(());
            }
            if kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED {
                if !last_reload
                    .get()
                    .is_some_and(|last| last.elapsed() < RELOAD_INTERVAL)
                {
                    last_reload.set(Some(Instant::now()));
                    if sender.is_some_and(|core| unsafe { core.Reload().is_ok() }) {
                        return Ok(());
                    }
                }
            } else if kind != COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED {
                return Ok(());
            }

            restarting.store(true, Ordering::Relaxed);
            restart(app.clone());
            Ok(())
        }));
        let mut token = 0;
        if let Err(error) = unsafe { core.add_ProcessFailed(&handler, &mut token) } {
            eprintln!("WebView2 recovery registration failed: {error}");
        }
    })
}
