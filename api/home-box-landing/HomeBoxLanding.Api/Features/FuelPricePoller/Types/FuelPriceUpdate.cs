namespace HomeBoxLanding.Api.Features.FuelPricePoller.Types;

/// <summary>
/// A price change for one station from an incremental Fuel Finder poll. A null price
/// means that fuel type was not in the update, so the stored price is kept.
/// </summary>
public class FuelPriceUpdate
{
    public string NodeId { get; set; } = "";
    // ReSharper disable once InconsistentNaming
    public double? Petrol_E5_Price { get; set; }
    // ReSharper disable once InconsistentNaming
    public double? Petrol_E10_Price { get; set; }
    // ReSharper disable once InconsistentNaming
    public double? Diesel_B7_Price { get; set; }
    public DateTime UpdatedAt { get; set; }
}
