// Stage capture helper: grabs ONE window (no cursor, works even if covered) and reports the real cursor separately.
// Written for the C# 5 compiler that ships with every Windows (csc.exe, .NET Framework 4).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

static class Helper
{
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct CURSORINFO { public int cbSize; public int flags; public IntPtr hCursor; public POINT pt; }
    [StructLayout(LayoutKind.Sequential)] struct ICONINFO { public bool fIcon; public int xHotspot; public int yHotspot; public IntPtr hbmMask; public IntPtr hbmColor; }

    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
    [DllImport("user32.dll")] static extern bool GetCursorInfo(ref CURSORINFO ci);
    [DllImport("user32.dll")] static extern bool GetIconInfo(IntPtr h, out ICONINFO ii);
    [DllImport("user32.dll")] static extern bool DrawIconEx(IntPtr hdc, int x, int y, IntPtr h, int w, int hh, uint step, IntPtr br, uint fl);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr o);
    [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int sz);

    static IntPtr hwnd;
    static Stream so;
    static readonly object lk = new object();
    static readonly HashSet<int> sent = new HashSet<int>();

    static byte[] I(params int[] v)
    {
        byte[] r = new byte[v.Length * 4];
        for (int i = 0; i < v.Length; i++) Buffer.BlockCopy(BitConverter.GetBytes(v[i]), 0, r, i * 4, 4);
        return r;
    }

    static void Send(byte type, byte[] a, byte[] b)
    {
        int len = a.Length + (b == null ? 0 : b.Length);
        lock (lk)
        {
            so.WriteByte(type);
            so.Write(BitConverter.GetBytes(len), 0, 4);
            so.Write(a, 0, a.Length);
            if (b != null) so.Write(b, 0, b.Length);
            so.Flush();
        }
    }

    static RECT Visible(IntPtr h)
    {
        RECT r;
        if (DwmGetWindowAttribute(h, 9, out r, Marshal.SizeOf(typeof(RECT))) != 0) GetWindowRect(h, out r);
        return r;
    }

    static void Main(string[] a)
    {
        SetProcessDPIAware();
        timeBeginPeriod(1);
        hwnd = new IntPtr(long.Parse(a[0]));
        int fps = Math.Max(1, int.Parse(a[1]));
        int maxW = int.Parse(a[2]), maxH = int.Parse(a[3]);
        long quality = long.Parse(a[4]);
        so = Console.OpenStandardOutput();

        new Thread(delegate ()
        {
            try { Stream si = Console.OpenStandardInput(); byte[] b = new byte[64]; while (si.Read(b, 0, 64) > 0) { } } catch { }
            Environment.Exit(0);
        }) { IsBackground = true }.Start();

        new Thread(CursorLoop) { IsBackground = true }.Start();
        FrameLoop(fps, maxW, maxH, quality);
    }

    static void FrameLoop(int fps, int maxW, int maxH, long quality)
    {
        ImageCodecInfo jpg = null;
        foreach (ImageCodecInfo c in ImageCodecInfo.GetImageEncoders()) if (c.MimeType == "image/jpeg") jpg = c;
        EncoderParameters ep = new EncoderParameters(1);
        ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, quality);

        Bitmap full = null, outB = null;
        Stopwatch sw = Stopwatch.StartNew();
        long next = 0, step = 1000 / fps;

        while (true)
        {
            try
            {
                if (!IsWindow(hwnd)) { Send(9, new byte[0], null); Environment.Exit(0); }
                if (!IsIconic(hwnd))
                {
                    RECT wr; GetWindowRect(hwnd, out wr);
                    RECT vr = Visible(hwnd);
                    int W = wr.R - wr.L, H = wr.B - wr.T;
                    int cx = vr.L - wr.L, cy = vr.T - wr.T, cw = vr.R - vr.L, ch = vr.B - vr.T;
                    if (W > 0 && H > 0 && cw > 0 && ch > 0 && cx >= 0 && cy >= 0 && cx + cw <= W && cy + ch <= H)
                    {
                        if (full == null || full.Width != W || full.Height != H)
                        {
                            if (full != null) full.Dispose();
                            full = new Bitmap(W, H, PixelFormat.Format32bppRgb);
                        }
                        using (Graphics g = Graphics.FromImage(full))
                        {
                            IntPtr dc = g.GetHdc();
                            PrintWindow(hwnd, dc, 2); // 2 = PW_RENDERFULLCONTENT (captures GPU-rendered apps like Chrome)
                            g.ReleaseHdc(dc);
                        }
                        double s = Math.Min(1.0, Math.Min((double)maxW / cw, (double)maxH / ch));
                        int ow = Math.Max(2, (int)(cw * s)), oh = Math.Max(2, (int)(ch * s));
                        if (outB == null || outB.Width != ow || outB.Height != oh)
                        {
                            if (outB != null) outB.Dispose();
                            outB = new Bitmap(ow, oh, PixelFormat.Format24bppRgb);
                        }
                        using (Graphics g2 = Graphics.FromImage(outB))
                        {
                            g2.InterpolationMode = InterpolationMode.Bilinear;
                            g2.DrawImage(full, new Rectangle(0, 0, ow, oh), cx, cy, cw, ch, GraphicsUnit.Pixel);
                        }
                        using (MemoryStream ms = new MemoryStream())
                        {
                            outB.Save(ms, jpg, ep);
                            Send(1, I(ow, oh, cw, ch), ms.ToArray());
                        }
                    }
                }
            }
            catch (Exception) { }

            next += step;
            long wait = next - sw.ElapsedMilliseconds;
            if (wait > 0) Thread.Sleep((int)wait); else next = sw.ElapsedMilliseconds;
        }
    }

    static void CursorLoop()
    {
        while (true)
        {
            try
            {
                CURSORINFO ci = new CURSORINFO();
                ci.cbSize = Marshal.SizeOf(typeof(CURSORINFO));
                if (GetCursorInfo(ref ci) && IsWindow(hwnd))
                {
                    bool showing = (ci.flags & 1) != 0;
                    RECT vr = Visible(hwnd);
                    int rx = ci.pt.X - vr.L, ry = ci.pt.Y - vr.T;
                    bool inside = rx >= 0 && ry >= 0 && rx < vr.R - vr.L && ry < vr.B - vr.T;
                    bool over = false;
                    if (showing && inside)
                    {
                        IntPtr under = WindowFromPoint(ci.pt);
                        // true only when the window under the mouse really belongs to the captured app (not covered by another app)
                        over = under != IntPtr.Zero && GetAncestor(under, 3) == GetAncestor(hwnd, 3);
                    }
                    int id = (int)(ci.hCursor.ToInt64() & 0x7fffffff);
                    if (ci.hCursor != IntPtr.Zero && !sent.Contains(id)) { sent.Add(id); SendShape(ci.hCursor, id); }
                    Send(2, I(over ? 1 : 0, rx, ry, id), null);
                }
            }
            catch (Exception) { }
            Thread.Sleep(8);
        }
    }

    static Bitmap Render(IntPtr hc, int S, Color bg)
    {
        Bitmap bmp = new Bitmap(S, S, PixelFormat.Format32bppRgb);
        using (Graphics g = Graphics.FromImage(bmp))
        {
            g.Clear(bg);
            IntPtr dc = g.GetHdc();
            DrawIconEx(dc, 0, 0, hc, 0, 0, 0, IntPtr.Zero, 3);
            g.ReleaseHdc(dc);
        }
        return bmp;
    }

    // Draw the cursor on black and on white, then recover true per-pixel alpha from the difference.
    static void SendShape(IntPtr hc, int id)
    {
        ICONINFO ii;
        if (!GetIconInfo(hc, out ii)) return;
        int hx = ii.xHotspot, hy = ii.yHotspot;
        if (ii.hbmMask != IntPtr.Zero) DeleteObject(ii.hbmMask);
        if (ii.hbmColor != IntPtr.Zero) DeleteObject(ii.hbmColor);
        const int S = 96;
        using (Bitmap bk = Render(hc, S, Color.Black))
        using (Bitmap wh = Render(hc, S, Color.White))
        using (Bitmap o = new Bitmap(S, S, PixelFormat.Format32bppArgb))
        {
            for (int y = 0; y < S; y++)
                for (int x = 0; x < S; x++)
                {
                    Color b = bk.GetPixel(x, y), w = wh.GetPixel(x, y);
                    int al = 255 - ((w.R - b.R) + (w.G - b.G) + (w.B - b.B)) / 3;
                    if (al > 255) al = 255;
                    if (al <= 0) { o.SetPixel(x, y, Color.FromArgb(0, 0, 0, 0)); continue; }
                    int r = Math.Min(255, b.R * 255 / al), gg = Math.Min(255, b.G * 255 / al), bl = Math.Min(255, b.B * 255 / al);
                    o.SetPixel(x, y, Color.FromArgb(al, r, gg, bl));
                }
            using (MemoryStream ms = new MemoryStream())
            {
                o.Save(ms, ImageFormat.Png);
                Send(3, I(id, hx, hy, S, S), ms.ToArray());
            }
        }
    }
}
