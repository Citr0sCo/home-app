using System.Net;
using System.Net.Http;
using System.Text;
using HomeBoxLanding.Api.Features.FuelPricePoller;
using HomeBoxLanding.Api.Features.FuelPricePoller.Types;
using Newtonsoft.Json;
using NUnit.Framework;

namespace HomeBoxLanding.Api.Tests.Features.FuelPricePoller;

[TestFixture]
public class FuelFinderClientTests
{
    [Test]
    public async Task GetAllStations_ReadsEveryBatchUntilAShortOne()
    {
        var handler = new BatchHandler(batchNumber => batchNumber switch
        {
            1 => Json(Stations(FuelFinderClient.BatchSize, "a")),
            2 => Json(Stations(FuelFinderClient.BatchSize, "b")),
            3 => Json(Stations(12, "c")),
            _ => throw new AssertionException($"Unexpected batch {batchNumber}")
        });

        var stations = await new FuelFinderClient(new HttpClient(handler)).GetAllStations("token");

        Assert.That(stations, Has.Count.EqualTo(FuelFinderClient.BatchSize * 2 + 12));
        Assert.That(handler.RequestedBatches, Is.EqualTo(new[] { 1, 2, 3 }));
        Assert.That(handler.Requests[0].RequestUri!.AbsolutePath, Is.EqualTo("/api/v1/pfs"));
        Assert.That(handler.Requests[0].Headers.Authorization!.ToString(), Is.EqualTo("Bearer token"));
    }

    [Test]
    public async Task GetAllPrices_StopsWhenTheBatchAfterAFullOneIsNotFound()
    {
        var handler = new BatchHandler(batchNumber => batchNumber == 1
            ? Json(Enumerable.Range(0, FuelFinderClient.BatchSize).Select(i => new FuelDataResponse { NodeId = $"n{i}" }).ToList())
            : new HttpResponseMessage(HttpStatusCode.NotFound));

        var prices = await new FuelFinderClient(new HttpClient(handler)).GetAllPrices("token");

        Assert.That(prices, Has.Count.EqualTo(FuelFinderClient.BatchSize));
        Assert.That(handler.Requests[0].RequestUri!.AbsolutePath, Is.EqualTo("/api/v1/pfs/fuel-prices"));
        Assert.That(handler.RequestedBatches, Is.EqualTo(new[] { 1, 2 }));
    }

    [Test]
    public void GetAllStations_ThrowsWhenABatchFails()
    {
        var handler = new BatchHandler(batchNumber => batchNumber == 1
            ? Json(Stations(FuelFinderClient.BatchSize, "a"))
            : new HttpResponseMessage(HttpStatusCode.InternalServerError));

        Assert.ThrowsAsync<HttpRequestException>(() => new FuelFinderClient(new HttpClient(handler)).GetAllStations("token"));
    }

    [Test]
    public void GetAllStations_ThrowsWhenTheFirstBatchIsNotFound()
    {
        var handler = new BatchHandler(_ => new HttpResponseMessage(HttpStatusCode.NotFound));

        Assert.ThrowsAsync<HttpRequestException>(() => new FuelFinderClient(new HttpClient(handler)).GetAllStations("token"));
    }

    private static List<FuelStationsResponse> Stations(int count, string prefix)
    {
        return Enumerable.Range(0, count).Select(i => new FuelStationsResponse { NodeId = $"{prefix}{i}" }).ToList();
    }

    private static HttpResponseMessage Json(object body)
    {
        return new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(JsonConvert.SerializeObject(body), Encoding.UTF8, "application/json")
        };
    }

    private sealed class BatchHandler(Func<int, HttpResponseMessage> respond) : HttpMessageHandler
    {
        public List<HttpRequestMessage> Requests { get; } = new();

        public List<int> RequestedBatches => Requests
            .Select(x => int.Parse(System.Web.HttpUtility.ParseQueryString(x.RequestUri!.Query)["batch-number"]!))
            .ToList();

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add(request);
            var batchNumber = int.Parse(System.Web.HttpUtility.ParseQueryString(request.RequestUri!.Query)["batch-number"]!);
            return Task.FromResult(respond(batchNumber));
        }
    }
}
