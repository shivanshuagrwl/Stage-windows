// Window mirroring uses a Windows-only compositor API.
pub fn list() -> Vec<(isize, String)> { crate::capture::list() }
pub fn fit(_h: isize, _w: i32, _height: i32) {}
pub struct Mirror;
impl Mirror {
    pub fn new(_dest: isize, _src: isize) -> Option<Self> { None }
    pub fn draw(&self, _w: i32, _h: i32, _scale: u64, _opacity: u8) {}
}
