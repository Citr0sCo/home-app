using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using HomeBoxLanding.Api.Features.FuelPricePoller.Types;
using HomeBoxLanding.Api.Features.Settings;
using Newtonsoft.Json;

namespace HomeBoxLanding.Api.Features.FuelPricePoller;

/// <summary>
/// Client for the UK government Fuel Finder API, written to stay well inside its
/// fair-use limits (reported as 30-100 requests a minute, one request at a time):
/// requests are sent one at a time and at least <see cref="MinRequestInterval"/>
/// apart, the access token is reused until it expires, and rate-limit or server
/// errors are retried a few times with backoff rather than straight away.
/// Station and price lists are paged in batches of <see cref="BatchSize"/> records.
/// </summary>
public class FuelFinderClient
{
    public const int BatchSize = 500;

    // Safety net against a misbehaving API returning full batches forever
    // (the UK has roughly 8,500 forecourts, i.e. ~17 batches).
    public const int MaxBatches = 50;

    public const int MaxRetries = 3;

    // 30 requests a minute at most, the lowest limit reported for the API.
    public static readonly TimeSpan MinRequestInterval = TimeSpan.FromSeconds(2);

    private static readonly TimeSpan RetryBaseDelay = TimeSpan.FromSeconds(30);
    private static readonly TimeSpan MaxRetryDelay = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan TokenExpiryMargin = TimeSpan.FromMinutes(5);

    private const string BaseUrl = "https://www.fuel-finder.service.gov.uk/api/v1";

    private static readonly HttpClient SharedHttpClient = CreateDefaultHttpClient();

    private readonly HttpClient _httpClient;
    private readonly Func<TimeSpan, CancellationToken, Task> _delay;
    private readonly Func<DateTime> _utcNow;
    private readonly Func<(string ClientId, string ClientSecret)> _credentials;
    private readonly SemaphoreSlim _requestLock = new(1, 1);

    private DateTime _lastRequestAt = DateTime.MinValue;
    private string? _token;
    private DateTime _tokenExpiresAt = DateTime.MinValue;

    public FuelFinderClient(
        HttpClient? httpClient = null,
        Func<TimeSpan, CancellationToken, Task>? delay = null,
        Func<DateTime>? utcNow = null,
        Func<(string ClientId, string ClientSecret)>? credentials = null)
    {
        _httpClient = httpClient ?? SharedHttpClient;
        _delay = delay ?? Task.Delay;
        _utcNow = utcNow ?? (() => DateTime.UtcNow);
        _credentials = credentials ?? (() => (
            SettingsService.ResolveValue("ASPNETCORE_FUEL_FINDER_CLIENT_ID") ?? "",
            SettingsService.ResolveValue("ASPNETCORE_FUEL_FINDER_CLIENT_SECRET") ?? ""));
    }

    public int RequestCount { get; private set; }

    public Task<List<FuelStationsResponse>> GetAllStations(CancellationToken cancellationToken = default)
    {
        return FetchAllBatches<FuelStationsResponse>("pfs", null, cancellationToken);
    }

    /// <summary>
    /// Gets prices for every station, or with <paramref name="changedSince"/> only the
    /// prices that changed since then, which is usually a single short batch.
    /// </summary>
    public Task<List<FuelDataResponse>> GetPrices(DateTime? changedSince = null, CancellationToken cancellationToken = default)
    {
        return FetchAllBatches<FuelDataResponse>("pfs/fuel-prices", changedSince, cancellationToken);
    }

    private async Task<string> GetToken(CancellationToken cancellationToken)
    {
        if (_token != null && _utcNow() < _tokenExpiresAt - TokenExpiryMargin)
            return _token;

        var (clientId, clientSecret) = _credentials();

        using var result = await SendAsync(() => new HttpRequestMessage(HttpMethod.Post, $"{BaseUrl}/oauth/generate_access_token")
        {
            Content = new FormUrlEncodedContent(new List<KeyValuePair<string, string>>
            {
                new("grant_type", "client_credentials"),
                new("client_id", clientId),
                new("client_secret", clientSecret),
                new("scope", "fuelfinder.read")
            })
        }, cancellationToken).ConfigureAwait(false);

        if (!result.IsSuccessStatusCode)
            throw new HttpRequestException($"Fuel Finder token request failed with status {(int)result.StatusCode}.");

        var response = JsonConvert.DeserializeObject<FuelDataTokenResponse>(
            await result.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false));

        var token = response?.Data?.AccessToken;

        if (string.IsNullOrWhiteSpace(token))
            throw new InvalidOperationException($"Fuel Finder token response did not contain an access token: {response?.Message}");

        _token = token;
        _tokenExpiresAt = _utcNow().AddSeconds(response!.Data.ExpiresIn > 0 ? response.Data.ExpiresIn : 3600);

        return token;
    }

    private async Task<List<T>> FetchAllBatches<T>(string path, DateTime? changedSince, CancellationToken cancellationToken)
    {
        var all = new List<T>();
        var query = changedSince == null
            ? ""
            : "&effective-start-timestamp=" + Uri.EscapeDataString(changedSince.Value.ToUniversalTime().ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture));

        for (var batchNumber = 1; batchNumber <= MaxBatches; batchNumber++)
        {
            var token = await GetToken(cancellationToken).ConfigureAwait(false);
            var url = $"{BaseUrl}/{path}?batch-number={batchNumber}{query}";

            using var result = await SendAsync(() =>
            {
                var request = new HttpRequestMessage(HttpMethod.Get, url);
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
                return request;
            }, cancellationToken).ConfigureAwait(false);

            // Past the last batch, and for "nothing changed since", the API answers
            // "not found" rather than an empty list.
            if (result.StatusCode == HttpStatusCode.NotFound && (batchNumber > 1 || changedSince != null))
                return all;

            if (!result.IsSuccessStatusCode)
                throw new HttpRequestException($"Fuel Finder request for {path} batch {batchNumber} failed with status {(int)result.StatusCode}.");

            var batch = JsonConvert.DeserializeObject<List<T>>(
                await result.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false)) ?? new List<T>();

            all.AddRange(batch);

            if (batch.Count < BatchSize)
                return all;
        }

        throw new InvalidOperationException($"Fuel Finder returned more than {MaxBatches} full batches for {path}; refusing to continue.");
    }

    /// <summary>
    /// Sends one request at a time, spaced at least <see cref="MinRequestInterval"/>
    /// apart, retrying rate-limit (429) and server errors with backoff.
    /// </summary>
    private async Task<HttpResponseMessage> SendAsync(Func<HttpRequestMessage> createRequest, CancellationToken cancellationToken)
    {
        await _requestLock.WaitAsync(cancellationToken).ConfigureAwait(false);

        try
        {
            for (var attempt = 0; ; attempt++)
            {
                var wait = _lastRequestAt + MinRequestInterval - _utcNow();
                if (wait > TimeSpan.Zero)
                    await _delay(wait, cancellationToken).ConfigureAwait(false);

                using var request = createRequest();
                _lastRequestAt = _utcNow();
                RequestCount++;

                var response = await _httpClient.SendAsync(request, cancellationToken).ConfigureAwait(false);

                if (!IsRetriable(response.StatusCode) || attempt >= MaxRetries)
                    return response;

                var retryDelay = GetRetryDelay(response, attempt);
                Console.WriteLine($"Fuel Finder answered {(int)response.StatusCode}; retrying in {retryDelay.TotalSeconds:0}s.");
                response.Dispose();

                await _delay(retryDelay, cancellationToken).ConfigureAwait(false);
            }
        }
        finally
        {
            _requestLock.Release();
        }
    }

    private static bool IsRetriable(HttpStatusCode statusCode)
    {
        return statusCode == HttpStatusCode.TooManyRequests || (int)statusCode >= 500;
    }

    private TimeSpan GetRetryDelay(HttpResponseMessage response, int attempt)
    {
        var backoff = RetryBaseDelay * Math.Pow(2, attempt);
        var retryAfter = response.Headers.RetryAfter;

        var requested = retryAfter?.Delta
                        ?? (retryAfter?.Date is { } date ? date.UtcDateTime - _utcNow() : (TimeSpan?)null);

        var delay = requested is { } r && r > backoff ? r : backoff;

        return delay > MaxRetryDelay ? MaxRetryDelay : delay;
    }

    private static HttpClient CreateDefaultHttpClient()
    {
        var httpClient = new HttpClient { Timeout = TimeSpan.FromSeconds(60) };
        httpClient.DefaultRequestHeaders.Add("Accept", "application/json");
        httpClient.DefaultRequestHeaders.Add("Accept-Language", "en-GB");
        httpClient.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
        return httpClient;
    }
}
