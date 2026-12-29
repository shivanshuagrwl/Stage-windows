//! Second engine: frame capture through xcap (Windows, macOS, Linux X11).
use mouse_position::mouse_position::Mouse;
use std::borrow::Cow;
use wry::http::{Response, Uri};
use xcap::Window;

#[allow(dead_code)] // Windows lists windows through win.rs
pub fn list() -> Vec<(isize, String)> {
    Window::all().unwrap_or_default().iter().filter(|w| !w.title().is_empty() && !w.title().starts_with("Stage"))
        .map(|w| (w.id() as isize, w.title().to_string())).collect()
}

/// /cap/{id}?w=max_width&cursor=1 answers with one BMP frame.
pub fn serve(uri: &Uri) -> Response<Cow<'static, [u8]>> {
    match frame(uri) {
        Some(b) => Response::builder().header("Content-Type", "image/bmp").body(Cow::Owned(b)).unwrap(),
        None => Response::builder().status(404).body(Cow::Borrowed(&[][..])).unwrap(),
    }
}
fn frame(uri: &Uri) -> Option<Vec<u8>> {
    let id: u32 = uri.path().strip_prefix("/cap/")?.parse().ok()?;
    let query = uri.query().unwrap_or("");
    let arg = |k: &str| query.split('&').find_map(|p| p.strip_prefix(k)?.strip_prefix('=')?.parse::<u32>().ok());
    let win = Window::all().ok()?.into_iter().find(|w| w.id() == id)?;
    let img = win.capture_image().ok()?;
    let (sw, sh) = (img.width() as usize, img.height() as usize);
    if sw == 0 || sh == 0 { return None }
    let w = arg("w").map_or(sw, |m| sw.min(m as usize)).max(1);
    let h = (sh * w / sw).max(1);
    // 32-bit top-down BMP: no compression, so it is cheap to make
    let mut out = vec![0u8; 54 + w * h * 4];
    out[..2].copy_from_slice(b"BM");
    for (at, v) in [(2, out.len() as i32), (10, 54), (14, 40), (18, w as i32), (22, -(h as i32))] { out[at..at + 4].copy_from_slice(&v.to_le_bytes()); }
    out[26] = 1;
    out[28] = 32;
    let src = img.as_raw();
    for y in 0..h {
        for x in 0..w {
            let (s, d) = (((y * sh / h) * sw + x * sw / w) * 4, 54 + (y * w + x) * 4);
            out[d..d + 4].copy_from_slice(&[src[s + 2], src[s + 1], src[s], 255]);
        }
    }
    if arg("cursor") == Some(1) {
        if let Mouse::Position { x, y } = Mouse::get_mouse_position() {
            let cx = (x - win.x()) as i64 * w as i64 / win.width().max(1) as i64;
            let cy = (y - win.y()) as i64 * h as i64 / win.height().max(1) as i64;
            // white dot with a dark ring
            for dy in -9i64..=9 {
                for dx in -9i64..=9 {
                    let (px, py, r) = (cx + dx, cy + dy, dx * dx + dy * dy);
                    if r <= 81 && px >= 0 && py >= 0 && px < w as i64 && py < h as i64 {
                        let d = 54 + (py as usize * w + px as usize) * 4;
                        out[d..d + 3].copy_from_slice(if r > 49 { &[0, 0, 0] } else { &[255, 255, 255] });
                    }
                }
            }
        }
    }
    Some(out)
}
