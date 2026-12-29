using System.Collections.Concurrent;
using System.Diagnostics;
namespace LingShu.Engine;

// The simulation thread alone owns the mutable world. UI and disk consumers only get snapshots.
public sealed class Clockwork<T, TCmd> : IDisposable where T : class
{
    readonly ConcurrentQueue<TCmd> queue = new();
    readonly Action<TCmd> apply;
    readonly Func<T> freeze;
    readonly Func<int> speed;
    readonly Action tick;
    readonly Action<string> log;
    readonly Thread thread, watch;
    readonly AutoResetEvent signal = new(false);
    volatile bool closing;
    volatile T view;
    long sim, ui;
    public string? Fault;
    public T View => view;
    public bool Stopped => !thread.IsAlive;
    public void Send(TCmd c) { queue.Enqueue(c); signal.Set(); }
    public void PaintBeat() => Interlocked.Exchange(ref ui, Environment.TickCount64);
    public Clockwork(Action<TCmd> apply, Func<T> freeze, Action tick, Func<int> speed, Action<string> log)
    {
        this.apply = apply; this.freeze = freeze; this.tick = tick; this.speed = speed; this.log = log;
        view = freeze(); sim = ui = Environment.TickCount64;
        thread = new Thread(Run) { IsBackground = true, Name = "World" };
        watch = new Thread(MonitorLoop) { IsBackground = true, Name = "Heartbeat" };
        thread.Start(); watch.Start();
    }
    void Run()
    {
        long prev = Stopwatch.GetTimestamp(); double debt = 0;
        try
        {
            // Flush commands already issued by the window (in particular a last F5)
            // before releasing the final snapshot. Do not advance time during that drain.
            while (!closing || !queue.IsEmpty)
            {
                Interlocked.Exchange(ref sim, Environment.TickCount64);
                var now = Stopwatch.GetTimestamp();
                debt += Math.Min(250, Stopwatch.GetElapsedTime(prev, now).TotalMilliseconds) * speed(); prev = now;
                bool dirty = false;
                for (int i = 0; i < 128 && queue.TryDequeue(out var c); i++) { apply(c); dirty = true; }
                for (int i = 0; !closing && i < 8 && debt >= 100 && speed() > 0; i++) { tick(); debt -= 100; dirty = true; }
                if (speed() == 0) debt = 0;
                if (dirty) view = freeze();
                if (!closing) signal.WaitOne(12);
            }
        }
        catch (Exception e) { Fault = e.ToString(); log("FATAL " + e); }
    }
    void MonitorLoop()
    {
        bool hung = false;
        while (!closing)
        {
            Thread.Sleep(500);
            if (closing) return;
            long t = Environment.TickCount64, a = t - Interlocked.Read(ref sim), b = t - Interlocked.Read(ref ui);
            bool stale = a > 3000 || b > 3000;
            if (stale != hung) log((stale ? "STALL" : "RECOVERED") + $" world={a}ms ui={b}ms queued={queue.Count}");
            hung = stale;
        }
    }
    public void Dispose()
    {
        closing = true; signal.Set();
        if (thread.Join(3000)) signal.Dispose();
    }
}
