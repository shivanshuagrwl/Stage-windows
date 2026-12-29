use std::mem::{size_of, zeroed};
use windows_sys::Win32::{Foundation::*, Graphics::Dwm::*, Graphics::Gdi::{CreateRoundRectRgn, SetWindowRgn}, UI::WindowsAndMessaging::*};

unsafe extern "system" fn each(h: HWND, out: LPARAM) -> BOOL {
    let mut cloaked = 0u32;
    DwmGetWindowAttribute(h, DWMWA_CLOAKED as _, &mut cloaked as *mut _ as _, size_of::<u32>() as u32);
    let mut t = [0u16; 200];
    let n = GetWindowTextW(h, t.as_mut_ptr(), 200);
    let mut pid = 0;
    GetWindowThreadProcessId(h, &mut pid);
    let tool = GetWindowLongW(h, GWL_EXSTYLE) as u32 & WS_EX_TOOLWINDOW != 0;
    if IsWindowVisible(h) != 0 && cloaked == 0 && n > 0 && !tool && pid != std::process::id() {
        (*(out as *mut Vec<(isize, String)>)).push((h as isize, String::from_utf16_lossy(&t[..n as usize])));
    }
    1
}
pub fn list() -> Vec<(isize, String)> {
    let mut v: Vec<(isize, String)> = Vec::new();
    unsafe { EnumWindows(Some(each), &mut v as *mut _ as LPARAM); }
    v
}

/// Size the window to exactly w x h pixels, keep it centred and round its corners.
pub fn fit(h: isize, w: i32, height: i32) {
    unsafe {
        let mut r: RECT = zeroed();
        GetWindowRect(h as _, &mut r);
        let x = (r.left + r.right - w) / 2;
        SetWindowPos(h as _, std::ptr::null_mut(), x, r.top, w, height, SWP_NOZORDER | SWP_NOACTIVATE);
        // curved ends: clip the window itself (corner diameter = 3/4 of the height)
        let d = 36.min(height);
        SetWindowRgn(h as _, CreateRoundRectRgn(0, 0, w + 1, height + 1, d, d), 1);
    }
}

/// Live GPU mirror of another window, drawn by Windows itself.
pub struct Mirror(isize);
impl Mirror {
    pub fn new(dest: isize, src: isize) -> Option<Self> {
        let mut t = 0;
        unsafe {
            if IsIconic(src as _) != 0 { ShowWindow(src as _, SW_SHOWNOACTIVATE); }
            (DwmRegisterThumbnail(dest as _, src as _, &mut t) >= 0).then(|| Mirror(t))
        }
    }
    /// scale: 0 fit, 1 fill (crop), 2 stretch
    pub fn draw(&self, w: i32, h: i32, scale: u64, opacity: u8) {
        unsafe {
            let mut s: SIZE = zeroed();
            DwmQueryThumbnailSourceSize(self.0, &mut s);
            let (sw, sh) = (s.cx.max(1), s.cy.max(1));
            let mut p: DWM_THUMBNAIL_PROPERTIES = zeroed();
            p.dwFlags = DWM_TNP_RECTDESTINATION | DWM_TNP_RECTSOURCE | DWM_TNP_OPACITY | DWM_TNP_VISIBLE;
            p.rcSource = RECT { left: 0, top: 0, right: sw, bottom: sh };
            p.rcDestination = RECT { left: 0, top: 0, right: w, bottom: h };
            let (rx, ry) = (w as f64 / sw as f64, h as f64 / sh as f64);
            if scale == 0 {
                let k = rx.min(ry);
                let (dw, dh) = ((sw as f64 * k) as i32, (sh as f64 * k) as i32);
                p.rcDestination = RECT { left: (w - dw) / 2, top: (h - dh) / 2, right: (w + dw) / 2, bottom: (h + dh) / 2 };
            } else if scale == 1 {
                let k = rx.max(ry);
                let (cw, ch) = ((w as f64 / k) as i32, (h as f64 / k) as i32);
                p.rcSource = RECT { left: (sw - cw) / 2, top: (sh - ch) / 2, right: (sw + cw) / 2, bottom: (sh + ch) / 2 };
            }
            p.opacity = opacity;
            p.fVisible = 1;
            DwmUpdateThumbnailProperties(self.0, &p);
        }
    }
}
impl Drop for Mirror { fn drop(&mut self) { unsafe { DwmUnregisterThumbnail(self.0); } } }
