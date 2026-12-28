using LingShu.ModKit;
public sealed class Spring : ISectMod
{
    public string Id => "valley.spring";
    public void Install(IRegistry api) => api.AtDawn(d => d.Day % 2 == 0 ?
        new Gift("山泉送来一筏草药。", Herbs: 2, Grain: d.Grain < 5 ? 3 : 0) : null);
}
