fn main() {
    #[cfg(windows)]
    {
    println!("cargo:rerun-if-changed=icon.ico");
    let mut r = winresource::WindowsResource::new();
    r.set_icon("icon.ico"); // resource id 1
    r.compile().expect("icon");
    }
}
