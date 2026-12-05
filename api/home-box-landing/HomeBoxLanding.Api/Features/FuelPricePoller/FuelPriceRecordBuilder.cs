using HomeBoxLanding.Api.Features.FuelPricePoller.Types;

namespace HomeBoxLanding.Api.Features.FuelPricePoller;

public static class FuelPriceRecordBuilder
{
    /// <summary>
    /// Joins the Fuel Finder price list to the station list on node id. Prices without a
    /// known station are skipped (there is no location to show them at), as are
    /// permanently closed stations. One record is returned per node id.
    /// </summary>
    public static List<FuelPriceRecord> Build(List<FuelStationsResponse> stations, List<FuelDataResponse> prices, DateTime now)
    {
        var stationsByNodeId = new Dictionary<string, FuelStationsResponse>();

        foreach (var station in stations)
        {
            if (!string.IsNullOrWhiteSpace(station.NodeId))
                stationsByNodeId[station.NodeId] = station;
        }

        var recordsByNodeId = new Dictionary<string, FuelPriceRecord>();

        foreach (var price in prices)
        {
            if (string.IsNullOrWhiteSpace(price.NodeId) || !stationsByNodeId.TryGetValue(price.NodeId, out var station))
                continue;

            if (station.PermanentClosure == true || station.Location == null)
                continue;

            var fuelPrices = price.FuelPrices ?? new List<FuelPrice>();

            recordsByNodeId[price.NodeId] = new FuelPriceRecord
            {
                Identifier = Guid.NewGuid(),
                NodeId = price.NodeId,
                Name = station.TradingName,
                Address = station.Location.AddressLine1,
                Postcode = station.Location.Postcode,
                Provider = ParseProviderName(station.BrandName),
                Brand = station.BrandName,
                Latitude = station.Location.Latitude,
                Longitude = station.Location.Longitude,
                Petrol_E5_Price = NormalisePrice(FindPrice(fuelPrices, "E5")),
                Petrol_E10_Price = NormalisePrice(FindPrice(fuelPrices, "E10")),
                Diesel_B7_Price = NormalisePrice(FindPrice(fuelPrices, "B7")),
                UpdatedAt = fuelPrices.Count > 0 ? fuelPrices.Max(x => x.PriceLastUpdated) : now,
                CreatedAt = now
            };
        }

        return recordsByNodeId.Values.ToList();
    }

    /// <summary>
    /// Fuel Finder reports prices in pence per litre (e.g. 139.9). Values that are
    /// already in pounds (e.g. 1.399) are kept, so everything is stored in pounds.
    /// </summary>
    public static double? NormalisePrice(double? price)
    {
        if (price is null or <= 0)
            return null;

        var inPounds = price > 10 ? price.Value / 100 : price.Value;

        return Math.Round(inPounds, 3);
    }

    public static FuelProvider ParseProviderName(string? brandName)
    {
        var parsedBrandName = (brandName ?? "").Trim().ToUpperInvariant();

        if (parsedBrandName.StartsWith("TESCO"))
            return FuelProvider.Tesco;

        if (parsedBrandName.StartsWith("ASDA"))
            return FuelProvider.Asda;

        if (parsedBrandName.StartsWith("APPLEGREEN"))
            return FuelProvider.Applegreen;

        if (parsedBrandName.StartsWith("BP"))
            return FuelProvider.BP;

        if (parsedBrandName.StartsWith("ESSO"))
            return FuelProvider.Esso;

        if (parsedBrandName.StartsWith("MORRISONS"))
            return FuelProvider.Morrisons;

        if (parsedBrandName.StartsWith("SAINSBURY"))
            return FuelProvider.Sainsburys;

        if (parsedBrandName.StartsWith("SHELL"))
            return FuelProvider.Shell;

        if (parsedBrandName.StartsWith("TEXACO"))
            return FuelProvider.Texaco;

        if (parsedBrandName.StartsWith("TOTAL"))
            return FuelProvider.Total;

        if (parsedBrandName.StartsWith("GULF"))
            return FuelProvider.Gulf;

        return FuelProvider.Unknown;
    }

    private static double? FindPrice(List<FuelPrice> fuelPrices, string fuelTypePrefix)
    {
        return fuelPrices.FirstOrDefault(x => x.FuelType != null && x.FuelType.StartsWith(fuelTypePrefix, StringComparison.OrdinalIgnoreCase))?.Price;
    }
}
