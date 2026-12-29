using System.Numerics;
using System.Runtime.InteropServices;
using Veldrid;
using Veldrid.SPIRV;
using Format = Veldrid.PixelFormat;
using BitmapFormat = System.Drawing.Imaging.PixelFormat;
using Viewport = Veldrid.Viewport;
using Buffer = Veldrid.DeviceBuffer;

namespace LingShu.Desktop;

// The host window supplies a Win32 surface. World vertices, depth testing,
// material shading and the final composite are submitted to the Vulkan queue.
// Readback is only needed by screenshots and the headless regression test.
sealed partial class VulkanWorld : IDisposable
{
    readonly GraphicsDevice gpu;
    readonly CommandList list;
    readonly Framebuffer frame;
    readonly Texture color, staging, terrain, atlas, sky, ui;
    readonly Buffer uniform;
    Buffer vertices;
    readonly Pipeline scene;
    readonly ResourceSet bindings;
    readonly Pipeline? present;
    readonly ResourceSet? final;
    readonly Stack<IDisposable> owned = [];
    readonly bool window;
    readonly Vector4[] camera = new Vector4[6];
    const Format Bgra = Format.B8_G8_R8_A8_UNorm;
    const int Sheet = 2048;
    T Keep<T>(T item) where T:IDisposable { owned.Push(item); return item; }
    public string Device => $"{gpu.BackendType} | {gpu.DeviceName} | {gpu.ApiVersion}";
    public int Presented { get; private set; }
    public int Triangles { get; private set; }
    public bool WorldVisible { get; set; }
    public VulkanWorld(IntPtr hwnd, Size size)
    {
        window = hwnd != IntPtr.Zero;
        var options = new GraphicsDeviceOptions(false) { PreferDepthRangeZeroToOne = true, PreferStandardClipSpaceYDirection = false };
        if (window)
        {
            options.HasMainSwapchain = true;
            var source = SwapchainSource.CreateWin32(hwnd, Marshal.GetHINSTANCE(typeof(Program).Module));
            gpu = GraphicsDevice.CreateVulkan(options, new SwapchainDescription(source, (uint)size.Width, (uint)size.Height, null, true));
        }
        else gpu = GraphicsDevice.CreateVulkan(options);
        if (gpu.BackendType != GraphicsBackend.Vulkan) throw new InvalidOperationException("需要 Vulkan 设备");
        try
        {
            var f = gpu.ResourceFactory;
            Texture Image(uint w, uint h, TextureUsage usage, Format fmt = Bgra) =>
                Keep(f.CreateTexture(TextureDescription.Texture2D(w,h,1,1,fmt,usage)));
            color = Image(Width, Height, TextureUsage.RenderTarget | TextureUsage.Sampled);
            staging = Image(Width, Height, TextureUsage.Staging);
            var depth = Image(Width, Height, TextureUsage.DepthStencil, Format.R32_Float);
            frame = Keep(f.CreateFramebuffer(new FramebufferDescription(depth,color)));
            terrain = Image(W*48,H*48,TextureUsage.Sampled);
            atlas = Image(Sheet, Sheet, TextureUsage.Sampled);
            sky = Image(Width,Height,TextureUsage.Sampled);
            ui = Image(Width,Height,TextureUsage.Sampled);
            vertices = Keep(f.CreateBuffer(new BufferDescription((uint)(data.Length * Marshal.SizeOf<Vertex>()), BufferUsage.VertexBuffer | BufferUsage.Dynamic)));
            uniform = Keep(f.CreateBuffer(new BufferDescription(96, BufferUsage.UniformBuffer | BufferUsage.Dynamic)));
            list = Keep(f.CreateCommandList());
            var layout = Keep(f.CreateResourceLayout(new ResourceLayoutDescription(
                new("Camera",ResourceKind.UniformBuffer,ShaderStages.Vertex | ShaderStages.Fragment),
                new("Floor",ResourceKind.TextureReadOnly,ShaderStages.Fragment),
                new("Sheet",ResourceKind.TextureReadOnly,ShaderStages.Fragment),
                new("Sky",ResourceKind.TextureReadOnly,ShaderStages.Fragment),
                new("Interface",ResourceKind.TextureReadOnly,ShaderStages.Fragment),
                new("Nearest",ResourceKind.Sampler,ShaderStages.Fragment),
                new("Linear",ResourceKind.Sampler,ShaderStages.Fragment))));
            TextureView ViewOf(Texture image) => Keep(f.CreateTextureView(image));
            bindings = Keep(f.CreateResourceSet(new ResourceSetDescription(layout, uniform,
                ViewOf(terrain),ViewOf(atlas),ViewOf(sky),ViewOf(ui),gpu.PointSampler,gpu.LinearSampler)));
            Shader[] Compile(string vs,string fs)
            {
                var s = f.CreateFromSpirv(new ShaderDescription(ShaderStages.Vertex,System.Text.Encoding.UTF8.GetBytes(vs),"main"),
                    new ShaderDescription(ShaderStages.Fragment,System.Text.Encoding.UTF8.GetBytes(fs),"main"));
                foreach (var shader in s) Keep(shader);
                return s;
            }
            var vertex = new VertexLayoutDescription(
                new VertexElementDescription("Position",VertexElementSemantic.TextureCoordinate,VertexElementFormat.Float3),
                new VertexElementDescription("Uv",VertexElementSemantic.TextureCoordinate,VertexElementFormat.Float2),
                new VertexElementDescription("Tint",VertexElementSemantic.TextureCoordinate,VertexElementFormat.Float4),
                new VertexElementDescription("Style",VertexElementSemantic.TextureCoordinate,VertexElementFormat.Float3));
            var p = new GraphicsPipelineDescription {
                BlendState = BlendStateDescription.SingleAlphaBlend,
                DepthStencilState = new DepthStencilStateDescription(true,true,ComparisonKind.LessEqual),
                RasterizerState = new RasterizerStateDescription(FaceCullMode.None,PolygonFillMode.Solid,FrontFace.Clockwise,true,false),
                PrimitiveTopology = PrimitiveTopology.TriangleList,
                ResourceLayouts = [layout],
                ShaderSet = new ShaderSetDescription([vertex],Compile(SurfaceVertex,SurfaceFragment)),
                Outputs = frame.OutputDescription
            };
            scene = Keep(f.CreateGraphicsPipeline(p));
            if (window)
            {
                var sampler = Keep(f.CreateResourceLayout(new ResourceLayoutDescription(
                    new("Screen",ResourceKind.TextureReadOnly,ShaderStages.Fragment),
                    new("Linear",ResourceKind.Sampler,ShaderStages.Fragment))));
                final = Keep(f.CreateResourceSet(new ResourceSetDescription(sampler, ViewOf(color),gpu.LinearSampler)));
                p.BlendState = BlendStateDescription.SingleOverrideBlend;
                p.DepthStencilState = DepthStencilStateDescription.Disabled;
                p.ResourceLayouts = [sampler];
                p.ShaderSet = new ShaderSetDescription([],Compile(BlitVertex,BlitFragment));
                p.Outputs = gpu.SwapchainFramebuffer.OutputDescription;
                present = Keep(f.CreateGraphicsPipeline(p));
            }
            using var blank = new Bitmap(Width,Height,BitmapFormat.Format32bppPArgb);
            Upload(sky,blank);
        }
        catch { Dispose(); throw; }
    }

    void Upload(Texture texture, Bitmap source)
    {
        var b = source.LockBits(new(0,0,source.Width,source.Height),ImageLockMode.ReadOnly,BitmapFormat.Format32bppPArgb);
        try { gpu.UpdateTexture(texture,b.Scan0,(uint)(b.Stride*source.Height),0,0,0,(uint)source.Width,(uint)source.Height,1,0,0); }
        finally { source.UnlockBits(b); }
    }
    public void UpdateFloor(int[] pixels) => gpu.UpdateTexture(terrain,pixels,0,0,0,W*48,H*48,1,0,0);
    public void UpdateSky(Bitmap background) => Upload(sky,background);

    public void Submit(Bitmap overlay, Rectangle output, Size client, Bitmap? grab = null)
    {
        if (window && (client.Width != gpu.SwapchainFramebuffer.Width || client.Height != gpu.SwapchainFramebuffer.Height))
        {
            gpu.WaitForIdle();
            gpu.ResizeMainWindow((uint)Math.Max(1,client.Width),(uint)Math.Max(1,client.Height));
        }
        Upload(ui,overlay);
        if (!WorldVisible) count = 0;
        Triangles = count / 3;
        ScreenQuad(-1);
        if (count * Marshal.SizeOf<Vertex>() > vertices.SizeInBytes)
        {
            gpu.WaitForIdle();
            vertices.Dispose();
            vertices = Keep(gpu.ResourceFactory.CreateBuffer(new BufferDescription((uint)(data.Length * Marshal.SizeOf<Vertex>()), BufferUsage.VertexBuffer | BufferUsage.Dynamic)));
        }
        list.Begin();
        list.UpdateBuffer(uniform,0,camera);
        list.UpdateBuffer(vertices,0,data.AsSpan(0,count));
        list.SetFramebuffer(frame);
        list.SetFullViewports();
        list.ClearColorTarget(0,new RgbaFloat(.035f,.065f,.10f,1));
        list.ClearDepthStencil(1);
        list.SetPipeline(scene); list.SetGraphicsResourceSet(0,bindings); list.SetVertexBuffer(0,vertices);
        list.Draw((uint)count);
        if (window)
        {
            list.SetFramebuffer(gpu.SwapchainFramebuffer);
            list.ClearColorTarget(0,RgbaFloat.Black);
            list.SetViewport(0,new Viewport(output.Left,output.Top,output.Width,output.Height,0,1));
            list.SetPipeline(present!); list.SetGraphicsResourceSet(0,final!); list.Draw(3);
        }
        if (grab != null) list.CopyTexture(color,staging);
        list.End(); gpu.SubmitCommands(list);
        if (window) gpu.SwapBuffers();
        Presented++;
        if (grab != null) Read(grab);
    }
    void Read(Bitmap target)
    {
        gpu.WaitForIdle();
        var source = gpu.Map(staging,MapMode.Read);
        var dst = target.LockBits(new(0,0,Width,Height),ImageLockMode.WriteOnly,BitmapFormat.Format32bppPArgb);
        try
        {
            byte[] row = new byte[Width*4];
            for (int y=0;y<Height;y++)
            {
                Marshal.Copy(source.Data+y*(int)source.RowPitch,row,0,row.Length);
                Marshal.Copy(row,0,dst.Scan0+y*dst.Stride,row.Length);
            }
        }
        finally { target.UnlockBits(dst); gpu.Unmap(staging); }
    }
    bool disposed;
    public void Dispose()
    {
        if (disposed) return;
        disposed = true;
        gpu.WaitForIdle();
        while (owned.Count>0) owned.Pop().Dispose();
        gpu.Dispose();
    }
}
