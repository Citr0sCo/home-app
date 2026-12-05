using System.Net;
using System.Net.Http.Headers;
using HomeBoxLanding.Api.Features.FuelPricePoller.Types;
using HomeBoxLanding.Api.Features.Settings;
using Newtonsoft.Json;

namespace HomeBoxLanding.Api.Features.FuelPricePoller;

/// <summary>
/// Client for the UK government Fuel Finder API. Station and price lists are paged
/// in batches of <see cref="BatchSize"/> records, so every batch has to be read to
/// get the whole country rather than the first few hundred forecourts.
/// </summary>
public class FuelFinderClient
{
    public const int BatchSize = 500;

    // Safety net against a misbehaving API returning full batches forever
    // (the UK has roughly 8,500 forecourts, i.e. ~17 batches).
    public const int MaxBatches = 200;

    private const string BaseUrl = "https://www.fuel-finder.service.gov.uk/api/v1";

    private static readonly HttpClient SharedHttpClient = CreateDefaultHttpClient();

    private readonly HttpClient _httpClient;

    public FuelFinderClient(HttpClient? httpClient = null)
    {
        _httpClient = httpClient ?? SharedHttpClient;
    }

    public async Task<string> GetToken(CancellationToken cancellationToken = default)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"{BaseUrl}/oauth/generate_access_token")
        {
            Content = new FormUrlEncodedContent(new List<KeyValuePair<string, string>>
            {
                new("grant_type", "client_credentials"),
                new("client_id", SettingsService.ResolveValue("ASPNETCORE_FUEL_FINDER_CLIENT_ID") ?? ""),
                new("client_secret", SettingsService.ResolveValue("ASPNETCORE_FUEL_FINDER_CLIENT_SECRET") ?? ""),
                new("scope", "fuelfinder.read")
            })
        };

        using var result = await _httpClient.SendAsync(request, cancellationToken).ConfigureAwait(false);

        if (!result.IsSuccessStatusCode)
            throw new HttpRequestException($"Fuel Finder token request failed with status {(int)result.StatusCode}.");

        var response = JsonConvert.DeserializeObject<FuelDataTokenResponse>(
            await result.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false));

        var token = response?.Data?.AccessToken;

        if (string.IsNullOrWhiteSpace(token))
            throw new InvalidOperationException($"Fuel Finder token response did not contain an access token: {response?.Message}");

        return token;
    }

    public Task<List<FuelStationsResponse>> GetAllStations(string token, CancellationToken cancellationToken = default)
    {
        return FetchAllBatches<FuelStationsResponse>("pfs", token, cancellationToken);
    }

    public Task<List<FuelDataResponse>> GetAllPrices(string token, CancellationToken cancellationToken = default)
    {
        return FetchAllBatches<FuelDataResponse>("pfs/fuel-prices", token, cancellationToken);
    }

    private async Task<List<T>> FetchAllBatches<T>(string path, string token, CancellationToken cancellationToken)
    {
        var all = new List<T>();

        for (var batchNumber = 1; batchNumber <= MaxBatches; batchNumber++)
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, $"{BaseUrl}/{path}?batch-number={batchNumber}");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

            using var result = await _httpClient.SendAsync(request, cancellationToken).ConfigureAwait(false);

            // When the total is an exact multiple of the batch size, asking for the
            // next batch can come back as "not found" rather than an empty list.
            if (result.StatusCode == HttpStatusCode.NotFound && batchNumber > 1)
                break;

            if (!result.IsSuccessStatusCode)
                throw new HttpRequestException($"Fuel Finder request for {path} batch {batchNumber} failed with status {(int)result.StatusCode}.");

            var batch = JsonConvert.DeserializeObject<List<T>>(
                await result.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false)) ?? new List<T>();

            all.AddRange(batch);

            if (batch.Count < BatchSize)
                return all;
        }

        if (all.Count >= MaxBatches * BatchSize)
            throw new InvalidOperationException($"Fuel Finder returned more than {MaxBatches} full batches for {path}; refusing to continue.");

        return all;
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
