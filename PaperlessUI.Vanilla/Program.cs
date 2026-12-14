// PaperlessUI.Vanilla: a plain HTML, CSS and JavaScript page (wwwroot) hosted by ASP.NET Core.
// The host does two jobs: it serves the files in wwwroot, and it forwards /api and /hangfire to
// PaperlessREST, so the page can call the backend on its own origin without CORS.

var builder = WebApplication.CreateBuilder(args);

// The forwarding rules live in the "ReverseProxy" section of appsettings.json, the same job
// proxy.conf.json does for the Angular dev server.
builder.Services.AddReverseProxy()
    .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"));

var app = builder.Build();

// Serving index.html for "/" takes these three calls, in this order:
// - UseDefaultFiles rewrites "/" to "/index.html". It only rewrites; it serves nothing itself.
// - UseStaticFiles serves that rewritten request from wwwroot.
// - MapStaticAssets serves every other file with caching and compression, but only the files the
//   build listed in its manifest, and its endpoints are matched before the rewrite happens.
// Leave out UseStaticFiles and "/" answers 404 while "/index.html" works, a common trap
// (Microsoft Learn, "Serve static files in ASP.NET Core apps", section "Serve default documents").
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapStaticAssets();

app.MapReverseProxy();

app.Run();
