mod booklet;
mod library;
use booklet::Booklet;
use library::{Change, Entry, Library};
use tauri::{AppHandle, Manager};

async fn with_library<T: Send + 'static>(
    app: AppHandle,
    action: impl FnOnce(&Library) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let data = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || action(&Library::new(&data)?))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn list_library(app: AppHandle) -> Result<Vec<Entry>, String> {
    with_library(app, Library::list).await
}
#[tauri::command]
async fn change_library(app: AppHandle, change: Change) -> Result<(), String> {
    with_library(app, move |l| l.change(change)).await
}
#[tauri::command]
async fn load_booklet(app: AppHandle, path: String) -> Result<Booklet, String> {
    with_library(app, move |l| l.load(&path)).await
}
#[tauri::command]
async fn save_booklet(app: AppHandle, path: String, book: Booklet) -> Result<u32, String> {
    with_library(app, move |l| l.save(&path, book)).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            list_library,
            change_library,
            load_booklet,
            save_booklet
        ])
        .run(tauri::generate_context!())
        .expect("Failed to run cher");
}
