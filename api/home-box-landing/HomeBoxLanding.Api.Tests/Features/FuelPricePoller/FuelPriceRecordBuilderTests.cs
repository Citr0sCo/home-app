using HomeBoxLanding.Api.Features.FuelPricePoller;
using HomeBoxLanding.Api.Features.FuelPricePoller.Types;
using NUnit.Framework;

namespace HomeBoxLanding.Api.Tests.Features.FuelPricePoller;

[TestFixture]
public class FuelPriceRecordBuilderTests
{
    private static readonly DateTime Now = new(2026, 12, 5, 12, 0, 0, DateTimeKind.Utc);

    [Test]
    public void Build_MatchesPricesToStationsByNodeIdNotTradingName()
    {
        var stations = new List<FuelStationsResponse>
        {
            Station("node-1", "TESCO EXTRA", "Tesco", 53.0, -2.1),
            Station("node-2", "TESCO EXTRA", "Tesco", 51.5, -0.1)
        };
        var prices = new List<FuelDataResponse>
        {
            Prices("node-2", ("E10", 139.9, Now.AddHours(-3))),
            Prices("node-1", ("E10", 135.9, Now.AddHours(-2)))
        };

        var records = FuelPriceRecordBuilder.Build(stations, prices, Now).OrderBy(x => x.NodeId).ToList();

        Assert.That(records.Select(x => x.NodeId), Is.EqualTo(new[] { "node-1", "node-2" }));
        Assert.That(records[0].Latitude, Is.EqualTo(53.0));
        Assert.That(records[0].Petrol_E10_Price, Is.EqualTo(1.359));
        Assert.That(records[1].Latitude, Is.EqualTo(51.5));
        Assert.That(records[1].Petrol_E10_Price, Is.EqualTo(1.399));
        Assert.That(records.All(x => x.Provider == FuelProvider.Tesco), Is.True);
    }

    [Test]
    public void Build_SkipsPricesWithoutAStationAndClosedStations()
    {
        var closed = Station("closed", "Closed", "BP", 1, 1);
        closed.PermanentClosure = true;
        var noLocation = Station("no-location", "Nowhere", "BP", 1, 1);
        noLocation.Location = null!;

        var records = FuelPriceRecordBuilder.Build(
            new List<FuelStationsResponse> { closed, noLocation, Station("open", "Open", null, 1, 1) },
            new List<FuelDataResponse>
            {
                Prices("closed", ("E10", 140.0, Now)),
                Prices("no-location", ("E10", 140.0, Now)),
                Prices("unknown", ("E10", 140.0, Now)),
                new() { NodeId = null! },
                Prices("open", ("E10", 140.0, Now))
            },
            Now);

        Assert.That(records.Select(x => x.NodeId), Is.EqualTo(new[] { "open" }));
        Assert.That(records[0].Provider, Is.EqualTo(FuelProvider.Unknown));
    }

    [Test]
    public void Build_KeepsOneRecordPerNodeIdAndUsesTheLatestPriceUpdate()
    {
        var records = FuelPriceRecordBuilder.Build(
            new List<FuelStationsResponse> { Station("node-1", "Shell Hanley", "Shell", 1, 1) },
            new List<FuelDataResponse>
            {
                Prices("node-1", ("E10", 150.0, Now.AddDays(-1))),
                Prices("node-1",
                    ("E10", 145.9, Now.AddDays(-10)),
                    ("E5", 155.9, Now.AddHours(-1)),
                    ("B7 Standard", 152.9, Now.AddDays(-2)))
            },
            Now);

        Assert.That(records, Has.Count.EqualTo(1));
        Assert.That(records[0].Petrol_E10_Price, Is.EqualTo(1.459));
        Assert.That(records[0].Petrol_E5_Price, Is.EqualTo(1.559));
        Assert.That(records[0].Diesel_B7_Price, Is.EqualTo(1.529));
        Assert.That(records[0].UpdatedAt, Is.EqualTo(Now.AddHours(-1)));
        Assert.That(records[0].CreatedAt, Is.EqualTo(Now));
    }

    [Test]
    public void BuildPriceUpdates_KeepsFuelTypesThatAreNotInTheUpdate()
    {
        var updates = FuelPriceRecordBuilder.BuildPriceUpdates(new List<FuelDataResponse>
        {
            Prices("node-1", ("E10", 139.9, Now.AddMinutes(-30))),
            Prices("node-1", ("B7", 149.9, Now.AddMinutes(-10))),
            Prices("node-2"),
            new() { NodeId = null! }
        });

        Assert.That(updates, Has.Count.EqualTo(1));
        Assert.That(updates[0].NodeId, Is.EqualTo("node-1"));
        Assert.That(updates[0].Petrol_E10_Price, Is.EqualTo(1.399));
        Assert.That(updates[0].Diesel_B7_Price, Is.EqualTo(1.499));
        Assert.That(updates[0].Petrol_E5_Price, Is.Null);
        Assert.That(updates[0].UpdatedAt, Is.EqualTo(Now.AddMinutes(-10)));
    }

    [TestCase(139.9, 1.399)]
    [TestCase(99.9, 0.999)]
    [TestCase(1.459, 1.459)]
    [TestCase(0.0, null)]
    [TestCase(null, null)]
    public void NormalisePrice_StoresPricesInPounds(double? price, double? expected)
    {
        Assert.That(FuelPriceRecordBuilder.NormalisePrice(price), Is.EqualTo(expected));
    }

    private static FuelStationsResponse Station(string nodeId, string tradingName, string? brand, double latitude, double longitude)
    {
        return new FuelStationsResponse
        {
            NodeId = nodeId,
            TradingName = tradingName,
            BrandName = brand!,
            Location = new Location { AddressLine1 = "1 Main Street", Postcode = "ST1 1AA", Latitude = latitude, Longitude = longitude }
        };
    }

    private static FuelDataResponse Prices(string nodeId, params (string FuelType, double Price, DateTime LastUpdated)[] prices)
    {
        return new FuelDataResponse
        {
            NodeId = nodeId,
            FuelPrices = prices.Select(x => new FuelPrice { FuelType = x.FuelType, Price = x.Price, PriceLastUpdated = x.LastUpdated }).ToList()
        };
    }
}
