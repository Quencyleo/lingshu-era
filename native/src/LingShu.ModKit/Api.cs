namespace LingShu.ModKit;

public interface ISectMod
{
    string Id { get; }
    void Install(IRegistry api);
}
public interface IRegistry
{
    void AtDawn(Func<Dawn, Gift?> rule);
}
public readonly record struct Dawn(int Day, int People, int Region, int Grain, int Bottles);
public sealed record Gift(string Message, int Grain = 0, int Herbs = 0, int Jade = 0);
