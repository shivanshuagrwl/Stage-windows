#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
os=$(uname -s)
if [ "$os" = Linux ]; then
  if command -v apt-get >/dev/null; then
    sudo apt-get update
    sudo apt-get install -y build-essential curl pkg-config libwebkit2gtk-4.1-dev libgtk-3-dev libxcb1-dev libxrandr-dev libdbus-1-dev libx11-dev gstreamer1.0-plugins-good gstreamer1.0-libav
  elif command -v dnf >/dev/null; then
    sudo dnf install -y gcc curl webkit2gtk4.1-devel gtk3-devel libxcb-devel libXrandr-devel dbus-devel libX11-devel
  elif command -v pacman >/dev/null; then
    sudo pacman -S --needed base-devel curl webkit2gtk-4.1 gtk3 gst-plugins-good gst-libav
  fi
elif [ "$os" = Darwin ]; then
  xcode-select -p >/dev/null 2>&1 || { xcode-select --install; echo "Run this again after the tools finish installing."; exit 1; }
else
  echo "On Windows, double-click install.bat"; exit 1
fi
command -v cargo >/dev/null || [ -f "$HOME/.cargo/env" ] || curl -sSf https://sh.rustup.rs | sh -s -- -y
[ -f "$HOME/.cargo/env" ] && . "$HOME/.cargo/env"
cargo build --release
if [ "$os" = Darwin ]; then
  app="$HOME/Applications/Stage.app/Contents"
  mkdir -p "$app/MacOS" "$app/Resources"
  cp target/release/stage "$app/MacOS/stage"
  sips -s format png icon.ico --out target/icon.png >/dev/null && sips -z 512 512 target/icon.png >/dev/null && sips -s format icns target/icon.png --out "$app/Resources/icon.icns" >/dev/null || true
  printf '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleExecutable</key><string>stage</string><key>CFBundleIdentifier</key><string>app.stage</string><key>CFBundleName</key><string>Stage</string><key>CFBundleIconFile</key><string>icon</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>' > "$app/Info.plist"
  echo "Installed: ~/Applications/Stage.app"
else
  d="$HOME/.local/share/stage"; mkdir -p "$d" "$HOME/.local/share/applications"
  cp target/release/stage icon.ico "$d/"
  printf '[Desktop Entry]\nType=Application\nName=Stage\nExec="%s/stage"\nIcon=%s/icon.ico\nCategories=AudioVideo;\n' "$d" "$d" > "$HOME/.local/share/applications/stage.desktop"
  echo "Installed: Stage is in your app menu."
fi
