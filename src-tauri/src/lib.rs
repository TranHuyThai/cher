mod booklet;
use booklet::Booklet;
use tauri::{AppHandle, Manager};

#[tauri::command]
fn load_booklet(app: AppHandle) -> Result<Booklet, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    booklet::load(&dir)
}

#[tauri::command]
async fn save_booklet(app: AppHandle, book: Booklet) -> Result<u32, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || booklet::save(&dir, book))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![load_booklet, save_booklet])
        .run(tauri::generate_context!())
        .expect("Failed to run cher");
}
