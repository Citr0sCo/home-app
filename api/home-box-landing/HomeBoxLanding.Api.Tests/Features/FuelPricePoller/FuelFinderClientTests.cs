using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Web;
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
        var api = new FakeFuelFinder(request => BatchNumber(request) switch
        {
            1 => Json(Stations(FuelFinderClient.BatchSize, "a")),
            2 => Json(Stations(FuelFinderClient.BatchSize, "b")),
            3 => Json(Stations(12, "c")),
            _ => throw new AssertionException($"Unexpected batch {BatchNumber(request)}")
        });

        var stations = await api.CreateClient().GetAllStations();

        Assert.That(stations, Has.Count.EqualTo(FuelFinderClient.BatchSize * 2 + 12));
        Assert.That(api.DataRequests.Select(BatchNumber), Is.EqualTo(new[] { 1, 2, 3 }));
        Assert.That(api.DataRequests[0].RequestUri!.AbsolutePath, Is.EqualTo("/api/v1/pfs"));
        Assert.That(api.DataRequests[0].Headers.Authorization!.ToString(), Is.EqualTo("Bearer token-1"));
    }

    [Test]
    public async Task GetPrices_StopsWhenTheBatchAfterAFullOneIsNotFound()
    {
        var api = new FakeFuelFinder(request => BatchNumber(request) == 1
            ? Json(Prices(FuelFinderClient.BatchSize))
            : new HttpResponseMessage(HttpStatusCode.NotFound));

        var prices = await api.CreateClient().GetPrices();

        Assert.That(prices, Has.Count.EqualTo(FuelFinderClient.BatchSize));
        Assert.That(api.DataRequests[0].RequestUri!.AbsolutePath, Is.EqualTo("/api/v1/pfs/fuel-prices"));
        Assert.That(api.DataRequests.Select(BatchNumber), Is.EqualTo(new[] { 1, 2 }));
    }

    [Test]
    public async Task GetPrices_AsksOnlyForChangesSinceTheGivenTime()
    {
        var api = new FakeFuelFinder(_ => Json(Prices(3)));

        var prices = await api.CreateClient().GetPrices(new DateTime(2026, 12, 5, 9, 30, 0, DateTimeKind.Utc));

        Assert.That(prices, Has.Count.EqualTo(3));
        Assert.That(api.DataRequests, Has.Count.EqualTo(1));
        Assert.That(HttpUtility.ParseQueryString(api.DataRequests[0].RequestUri!.Query)["effective-start-timestamp"],
            Is.EqualTo("2026-12-05 09:30:00"));
    }

    [Test]
    public async Task GetPrices_TreatsNotFoundAsNoChangesForAnIncrementalPoll()
    {
        var api = new FakeFuelFinder(_ => new HttpResponseMessage(HttpStatusCode.NotFound));

        var prices = await api.CreateClient().GetPrices(DateTime.UtcNow.AddHours(-2));

        Assert.That(prices, Is.Empty);
    }

    [Test]
    public void GetAllStations_ThrowsWhenTheFirstBatchIsNotFound()
    {
        var api = new FakeFuelFinder(_ => new HttpResponseMessage(HttpStatusCode.NotFound));

        Assert.ThrowsAsync<HttpRequestException>(() => api.CreateClient().GetAllStations());
    }

    [Test]
    public async Task ReusesTheTokenUntilItIsAboutToExpire()
    {
        var api = new FakeFuelFinder(_ => Json(Stations(1, "a")), tokenLifetimeSeconds: 3600);
        var client = api.CreateClient();

        await client.GetAllStations();
        await client.GetPrices(DateTime.UtcNow);
        Assert.That(api.TokenRequests, Is.EqualTo(1));

        api.Clock.Advance(TimeSpan.FromMinutes(56));
        await client.GetAllStations();

        Assert.That(api.TokenRequests, Is.EqualTo(2));
        Assert.That(api.DataRequests.Last().Headers.Authorization!.ToString(), Is.EqualTo("Bearer token-2"));
    }

    [Test]
    public async Task SpacesRequestsAtLeastTheMinimumIntervalApart()
    {
        var api = new FakeFuelFinder(request => BatchNumber(request) < 4
            ? Json(Stations(FuelFinderClient.BatchSize, "a"))
            : Json(Stations(1, "b")));

        await api.CreateClient().GetAllStations();

        var times = api.RequestTimes;
        Assert.That(times, Has.Count.EqualTo(5)); // token + 4 batches
        for (var i = 1; i < times.Count; i++)
            Assert.That(times[i] - times[i - 1], Is.GreaterThanOrEqualTo(FuelFinderClient.MinRequestInterval));
    }

    [Test]
    public async Task RetriesRateLimitedRequestsAfterTheRequestedDelay()
    {
        var calls = 0;
        var api = new FakeFuelFinder(_ =>
        {
            if (calls++ > 0)
                return Json(Stations(1, "a"));

            var response = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
            response.Headers.RetryAfter = new RetryConditionHeaderValue(TimeSpan.FromSeconds(90));
            return response;
        });

        var stations = await api.CreateClient().GetAllStations();

        Assert.That(stations, Has.Count.EqualTo(1));
        Assert.That(api.DataRequests, Has.Count.EqualTo(2));
        Assert.That(api.RequestTimes[2] - api.RequestTimes[1], Is.GreaterThanOrEqualTo(TimeSpan.FromSeconds(90)));
    }

    [Test]
    public void GivesUpAfterTheMaximumNumberOfRetries()
    {
        var api = new FakeFuelFinder(_ => new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));

        Assert.ThrowsAsync<HttpRequestException>(() => api.CreateClient().GetAllStations());
        Assert.That(api.DataRequests, Has.Count.EqualTo(FuelFinderClient.MaxRetries + 1));
    }

    [Test]
    public void DoesNotRetryClientErrors()
    {
        var api = new FakeFuelFinder(_ => new HttpResponseMessage(HttpStatusCode.Forbidden));

        Assert.ThrowsAsync<HttpRequestException>(() => api.CreateClient().GetAllStations());
        Assert.That(api.DataRequests, Has.Count.EqualTo(1));
    }

    private static int BatchNumber(HttpRequestMessage request)
    {
        return int.Parse(HttpUtility.ParseQueryString(request.RequestUri!.Query)["batch-number"]!);
    }

    private static List<FuelStationsResponse> Stations(int count, string prefix)
    {
        return Enumerable.Range(0, count).Select(i => new FuelStationsResponse { NodeId = $"{prefix}{i}" }).ToList();
    }

    private static List<FuelDataResponse> Prices(int count)
    {
        return Enumerable.Range(0, count).Select(i => new FuelDataResponse { NodeId = $"n{i}" }).ToList();
    }

    private static HttpResponseMessage Json(object body)
    {
        return new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(JsonConvert.SerializeObject(body), Encoding.UTF8, "application/json")
        };
    }

    private sealed class FakeClock
    {
        public DateTime Now { get; private set; } = new(2026, 12, 5, 12, 0, 0, DateTimeKind.Utc);

        public void Advance(TimeSpan by) => Now += by;
    }

    /// <summary>Fake Fuel Finder: answers token requests itself and data requests via the callback.</summary>
    private sealed class FakeFuelFinder(Func<HttpRequestMessage, HttpResponseMessage> respond, int tokenLifetimeSeconds = 3600) : HttpMessageHandler
    {
        public FakeClock Clock { get; } = new();
        public int TokenRequests { get; private set; }
        public List<HttpRequestMessage> DataRequests { get; } = new();
        public List<DateTime> RequestTimes { get; } = new();

        public FuelFinderClient CreateClient()
        {
            return new FuelFinderClient(
                new HttpClient(this),
                (delay, _) =>
                {
                    Clock.Advance(delay);
                    return Task.CompletedTask;
                },
                () => Clock.Now,
                () => ("test-client", "test-secret"));
        }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            RequestTimes.Add(Clock.Now);

            if (request.RequestUri!.AbsolutePath.EndsWith("/oauth/generate_access_token"))
            {
                TokenRequests++;
                return Task.FromResult(Json(new
                {
                    success = true,
                    data = new { access_token = $"token-{TokenRequests}", expires_in = tokenLifetimeSeconds }
                }));
            }

            DataRequests.Add(request);
            return Task.FromResult(respond(request));
        }
    }
}
