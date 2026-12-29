#![windows_subsystem = "windows"]
use global_hotkey::{hotkey::{Code, HotKey, Modifiers}, GlobalHotKeyEvent, GlobalHotKeyManager, HotKeyState};
use serde_json::{json, Value};
use std::{borrow::Cow, fs, io::{Read, Seek, SeekFrom}, path::PathBuf, sync::{Arc, Mutex}};
use tao::{dpi::PhysicalPosition, dpi::LogicalSize, event::{Event, WindowEvent}, event_loop::{ControlFlow, EventLoopBuilder}, window::{Fullscreen, WindowBuilder}};
#[cfg(windows)]
use tao::{platform::windows::{IconExtWindows, WindowExtWindows}, window::Icon};
use wry::{http::{Request, Response}, WebViewBuilder};

#[cfg_attr(not(windows), path = "nowin.rs")]
mod win;
mod capture;
type Files = Arc<Mutex<Vec<PathBuf>>>;
enum Msg { Ipc(String), Key(u32) }

fn serve(files: &Files, req: Request<Vec<u8>>) -> Response<Cow<'static, [u8]>> {
    let path = req.uri().path();
    let page = match path { "/bar" | "/hud" => Some(include_str!("bar.html")), "/out" => Some(include_str!("out.html")), _ => None };
    if let Some(p) = page {
        return Response::builder().header("Content-Type", "text/html; charset=utf-8").body(Cow::Borrowed(p.as_bytes())).unwrap();
    }
    let not_found = || Response::builder().status(404).body(Cow::Borrowed(&[][..])).unwrap();
    let file = path.strip_prefix("/m/").and_then(|s| s.parse::<usize>().ok()).and_then(|i| files.lock().unwrap().get(i).cloned());
    let Some(file) = file else { return not_found() };
    let Ok(mut f) = fs::File::open(&file) else { return not_found() };
    let len = f.metadata().map(|m| m.len()).unwrap_or(0);
    let mime = match file.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase().as_str() {
        "mp4" => "video/mp4", "webm" => "video/webm", "png" => "image/png", "gif" => "image/gif", "webp" => "image/webp", _ => "image/jpeg" };
    // Video seeking needs byte ranges; send at most 4 MB per request.
    let range = req.headers().get("range").and_then(|v| v.to_str().ok()).and_then(|v| v.strip_prefix("bytes="))
        .and_then(|v| v.split_once('-')).and_then(|(a, b)| Some((a.parse::<u64>().ok()?, b.parse::<u64>().ok())));
    let res = Response::builder().header("Content-Type", mime).header("Accept-Ranges", "bytes");
    let mut buf = Vec::new();
    match range {
        Some((start, end)) if start < len => {
            let end = end.unwrap_or(len - 1).min(len - 1).min(start + 4_000_000);
            if f.seek(SeekFrom::Start(start)).is_err() || f.take((end + 1).saturating_sub(start)).read_to_end(&mut buf).is_err() { return not_found() }
            res.status(206).header("Content-Range", format!("bytes {start}-{end}/{len}")).body(Cow::Owned(buf)).unwrap()
        }
        _ => { if f.read_to_end(&mut buf).is_err() { return not_found() } res.body(Cow::Owned(buf)).unwrap() }
    }
}

fn item(files: &Files, p: PathBuf, secs: u64) -> Value {
    let name = p.file_name().unwrap_or_default().to_string_lossy().into_owned();
    let video = matches!(p.extension().and_then(|e| e.to_str()).map(str::to_lowercase).as_deref(), Some("mp4" | "webm"));
    let mut f = files.lock().unwrap();
    f.push(p);
    json!({ "id": f.len() - 1, "name": name, "video": video, "secs": secs })
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let el = EventLoopBuilder::<Msg>::with_user_event().build();
    let files: Files = Default::default();
    let save = PathBuf::from(std::env::var("APPDATA").or_else(|_| std::env::var("HOME")).unwrap_or_else(|_| ".".into())).join("stage-flow.json");

    let out_win = WindowBuilder::new().with_title("Stage Output").with_decorations(false).with_visible(false).build(&el)?;
    let bar_win = WindowBuilder::new().with_title("Stage").with_decorations(false)
        .with_inner_size(LogicalSize::new(880.0, 560.0)).build(&el)?;
    let hud_win = WindowBuilder::new().with_title("Stage Bar").with_decorations(false).with_always_on_top(true)
        .with_resizable(false).with_visible(false).with_inner_size(LogicalSize::new(680.0, 56.0)).build(&el)?;

    #[cfg(windows)]
    for w in [&bar_win, &hud_win, &out_win] { w.set_window_icon(Icon::from_resource(1, None).ok()); }

    let make = |win: &tao::window::Window, page: &str| {
        let (f, proxy) = (files.clone(), el.create_proxy());
        #[cfg(target_os = "linux")]
        let builder = {
            use tao::platform::unix::WindowExtUnix;
            use wry::WebViewBuilderExtUnix;
            WebViewBuilder::new_gtk(win.default_vbox().expect("gtk box"))
        };
        #[cfg(not(target_os = "linux"))]
        let builder = WebViewBuilder::new(win);
        builder
            .with_asynchronous_custom_protocol("stage".into(), move |r, res| {
                if r.uri().path().starts_with("/cap/") { std::thread::spawn(move || res.respond(capture::serve(r.uri()))); }
                else { res.respond(serve(&f, r)); }
            })
            .with_ipc_handler(move |r| { let _ = proxy.send_event(Msg::Ipc(r.into_body())); })
            .with_url(format!("{}{page}", if cfg!(windows) { "http://stage.localhost/" } else { "stage://localhost/" }))
            .build()
    };
    let out = make(&out_win, "out")?;
    let bar = make(&bar_win, "bar")?;
    let hud = make(&hud_win, "hud")?;

    let keys = GlobalHotKeyManager::new()?;
    // registered only while live, so these keys work normally the rest of the time
    let hot: Vec<(HotKey, &str)> = [(None, Code::F4, "back"), (Some(Modifiers::SHIFT), Code::F4, "hide"), (None, Code::F6, "hud"),
        (None, Code::F7, "prev"), (None, Code::F8, "toggle"), (None, Code::F9, "next"), (None, Code::F10, "break")]
        .into_iter().map(|(m, c, cmd)| (HotKey::new(m, c), cmd)).collect();
    let map: Vec<(u32, &str)> = hot.iter().map(|(k, c)| (k.id(), *c)).collect();
    let proxy = el.create_proxy();
    GlobalHotKeyEvent::set_event_handler(Some(move |e: GlobalHotKeyEvent| {
        if e.state == HotKeyState::Pressed { let _ = proxy.send_event(Msg::Key(e.id)); }
    }));

    let mut mirror: Option<win::Mirror> = None;
    let (mut fade, mut scale) = (None::<std::time::Instant>, 0u64);
    #[cfg(windows)]
    let dest = out_win.hwnd() as isize;
    #[cfg(not(windows))]
    let dest = 0isize;
    #[cfg(windows)]
    let hud_id = hud_win.hwnd() as isize;
    #[cfg(not(windows))]
    let hud_id = 0isize;
    let mut opts = json!({ "engine": "native", "scale": 0, "fps": 30, "cursor": false });
    el.run(move |event, target, flow| {
        *flow = ControlFlow::Wait;
        let send = |v: Value| { let _ = out.evaluate_script(&format!("cmd({v})")); };
        let size = out_win.inner_size();
        let (w, h) = (size.width as i32, size.height as i32);
        if let Some(t) = fade {
            let p = (t.elapsed().as_secs_f32() / 0.24).min(1.0);
            let a = ((1.0 - (1.0 - p).powi(3)) * 255.0) as u8; // ease-out
            if let Some(m) = &mirror { m.draw(w, h, scale, a); }
            if a == 255 { fade = None } else { *flow = ControlFlow::Poll }
        }
        let both = |js: String| { let _ = bar.evaluate_script(&js); let _ = hud.evaluate_script(&js); };
        let msg: Value = match event {
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } => { *flow = ControlFlow::Exit; return }
            Event::UserEvent(Msg::Ipc(s)) => serde_json::from_str(&s).unwrap_or_default(),
            Event::UserEvent(Msg::Key(id)) => match map.iter().find(|m| m.0 == id) { Some(m) => json!({ "t": m.1 }), None => return },
            _ => return,
        };
        match msg["t"].as_str().unwrap_or("") {
            "out_ready" => {
                let mut saved: Value = fs::read(&save).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(json!([]));
                // version 1 saved a single list
                if saved.get(0).map_or(true, |v| v.get("items").is_none()) { saved = json!([{ "name": "Flow 1", "items": saved }]); }
                let flows: Vec<Value> = saved.as_array().into_iter().flatten().map(|fl| {
                    let items: Vec<Value> = fl["items"].as_array().into_iter().flatten()
                        .filter_map(|v| Some((PathBuf::from(v["path"].as_str()?), v["secs"].as_u64().unwrap_or(8))))
                        .filter(|x| x.0.exists()).map(|(p, s)| item(&files, p, s)).collect();
                    json!({ "name": fl["name"], "items": items })
                }).collect();
                send(json!({ "t": "load", "flows": flows }));
            }
            "bar_ready" => {
                let mons: Vec<String> = bar_win.available_monitors().enumerate().map(|(i, m)| format!("Display {} · {}×{}", i + 1, m.size().width, m.size().height)).collect();
                both(format!("monitors({})", json!(mons)));
                send(json!({ "t": "sync" }));
            }
            "pick" => if let Some(ps) = rfd::FileDialog::new().set_parent(&bar_win).add_filter("Media", &["jpg", "jpeg", "png", "webp", "gif", "mp4", "webm"]).pick_files() {
                let items: Vec<Value> = ps.into_iter().map(|p| item(&files, p, 8)).collect();
                send(json!({ "t": "add", "items": items }));
            },
            "live" => {
                let mon = target.available_monitors().nth(msg["m"].as_u64().unwrap_or(0) as usize);
                out_win.set_fullscreen(Some(Fullscreen::Borderless(mon)));
                out_win.set_visible(true);
                for (k, _) in &hot { let _ = keys.register(*k); } // skip keys another app owns
                let _ = out_win.set_ignore_cursor_events(true);
                // control bar goes on a different screen from the output when there is one
                let other = target.available_monitors().enumerate().find(|x| x.0 != msg["m"].as_u64().unwrap_or(0) as usize).map(|x| x.1)
                    .or_else(|| target.primary_monitor());
                if let Some(o) = other {
                    let x = o.position().x + (o.size().width as i32 - hud_win.outer_size().width as i32) / 2;
                    hud_win.set_outer_position(PhysicalPosition::new(x, o.position().y + 16));
                }
                hud_win.set_visible(true);
                let _ = hud.evaluate_script("pop()");
                send(json!({ "t": "live", "on": true }));
            }
            "hide" => { for (k, _) in &hot { let _ = keys.unregister(*k); } mirror = None; out_win.set_visible(false); send(json!({ "t": "live", "on": false })); }
            "hud" => { let v = !hud_win.is_visible(); hud_win.set_visible(v); if v { let _ = hud.evaluate_script("pop()"); } }
            "drag" => { let _ = if msg["hud"] == true { hud_win.drag_window() } else { bar_win.drag_window() }; }
            "fit" => {
                let (w, h) = (msg["w"].as_u64().unwrap_or(600) as i32, msg["h"].as_u64().unwrap_or(56) as i32);
                if cfg!(windows) { win::fit(hud_id, w, h) } else { hud_win.set_inner_size(tao::dpi::PhysicalSize::new(w, h)) }
            }
            "min" => bar_win.set_minimized(true),
            "max" => bar_win.set_maximized(!bar_win.is_maximized()),
            "studio" => { bar_win.set_minimized(false); bar_win.set_focus(); }
            "windows" => both(format!("windows({})", json!(win::list()))),
            "site" => {
                let open = if cfg!(windows) { "explorer" } else if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
                let _ = std::process::Command::new(open).arg("https://shivanshu.runs-on.dev/").spawn();
            }
            "opts" => opts = msg.clone(),
            "window" => if let Some(id) = msg["id"].as_i64() {
                scale = opts["scale"].as_u64().unwrap_or(0);
                // the compositor engine exists on Windows only and never draws the cursor
                if cfg!(windows) && opts["engine"] == "native" && opts["cursor"] != true {
                    mirror = win::Mirror::new(dest, id as _);
                    if let Some(m) = &mirror {
                        fade = Some(std::time::Instant::now());
                        m.draw(w, h, scale, 0);
                        *flow = ControlFlow::Poll;
                        send(json!({ "t": "cover", "on": true }));
                        both(format!("onwin({id})"));
                    }
                } else {
                    mirror = None;
                    send(json!({ "t": "stream", "id": id, "scale": scale, "fps": opts["fps"], "cursor": opts["cursor"] }));
                    both(format!("onwin({id})"));
                }
            },
            "back" | "break" => { mirror = None; both("onwin(0)".into()); send(json!({ "t": if msg["t"] == "back" { "back" } else { "break" } })); }
            "quit" => *flow = ControlFlow::Exit,
            "state" => {
                let f = files.lock().unwrap();
                let flows: Vec<Value> = msg["flows"].as_array().into_iter().flatten().map(|fl| {
                    let items: Vec<Value> = fl["items"].as_array().into_iter().flatten()
                        .filter_map(|x| Some(json!({ "path": f.get(x["id"].as_u64()? as usize)?, "secs": x["secs"] }))).collect();
                    json!({ "name": fl["name"], "items": items })
                }).collect();
                let _ = fs::write(&save, json!(flows).to_string());
                both(format!("state({msg})"));
            }
            _ => send(msg),
        }
    });
}
