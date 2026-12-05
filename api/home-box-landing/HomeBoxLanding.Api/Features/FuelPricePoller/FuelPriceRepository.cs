using HomeBoxLanding.Api.Data;
using HomeBoxLanding.Api.Features.FuelPricePoller.Types;

namespace HomeBoxLanding.Api.Features.FuelPricePoller;

public class FuelPriceRepository
{
    public List<FuelPriceModel> GetFuelPrices(double latitude, double longitude, int rangeInMeters = 10000, int maxResults = 1000)
    {
        using (var context = new DatabaseContext())
        using (var transaction = context.Database.BeginTransaction())
        {
            try
            {
                var records = context.FuelPrices.ToList();
                return records
                    .Select(x => new FuelPriceModel
                    {
                        Identifier = x.Identifier,
                        Name = x.Name,
                        Address = x.Address,
                        Postcode = x.Postcode,
                        Provider = x.Provider,
                        Brand = x.Brand,
                        Latitude = x.Latitude,
                        Longitude = x.Longitude,
                        Petrol_E5_Price = x.Petrol_E5_Price ?? 0,
                        Petrol_E10_Price = x.Petrol_E10_Price ?? 0,
                        Diesel_B7_Price = x.Diesel_B7_Price ?? 0,
                        UpdatedAt = x.UpdatedAt,
                        CreatedAt = x.CreatedAt,
                        DistanceInMeters = Haversine.Calculate(latitude, longitude, x.Latitude, x.Longitude)
                    })
                    .Where(x => x.DistanceInMeters < rangeInMeters && x.UpdatedAt > DateTime.UtcNow.AddDays(-365))
                    .OrderBy(x => x.Petrol_E10_Price)
                    .ThenBy(x => x.DistanceInMeters)
                    .Take(maxResults)
                    .ToList();
            }
            catch (Exception exception)
            {
                Console.WriteLine(exception);
            }

            return new List<FuelPriceModel>();
        }
    }
    
    /// <summary>
    /// Replaces the stored prices with a complete Fuel Finder snapshot: stations are
    /// matched on node id, and rows for stations no longer in the feed (closed
    /// stations, or rows from the retailer feeds used before Fuel Finder) are removed.
    /// Only call this with the full station list, never with a partial download.
    /// </summary>
    public async Task SaveFuelPrices(List<FuelPriceRecord> records, CancellationToken cancellationToken = default)
    {
        await using var context = new DatabaseContext();
        await using var transaction = await context.Database.BeginTransactionAsync(cancellationToken).ConfigureAwait(false);

        try
        {
            var existingRecords = context.FuelPrices.ToList();
            var existingByNodeId = existingRecords
                .Where(x => x.NodeId != null)
                .GroupBy(x => x.NodeId!)
                .ToDictionary(x => x.Key, x => x.First());

            var incomingNodeIds = new HashSet<string>();

            foreach (var record in records)
            {
                if (record.NodeId == null || !incomingNodeIds.Add(record.NodeId))
                    continue;

                if (!existingByNodeId.TryGetValue(record.NodeId, out var existingRecord))
                {
                    await context.AddAsync(record, cancellationToken).ConfigureAwait(false);
                    continue;
                }

                existingRecord.Name = record.Name;
                existingRecord.Address = record.Address;
                existingRecord.Postcode = record.Postcode;
                existingRecord.Provider = record.Provider;
                existingRecord.Brand = record.Brand;
                existingRecord.Latitude = record.Latitude;
                existingRecord.Longitude = record.Longitude;
                existingRecord.Petrol_E5_Price = record.Petrol_E5_Price;
                existingRecord.Petrol_E10_Price = record.Petrol_E10_Price;
                existingRecord.Diesel_B7_Price = record.Diesel_B7_Price;
                existingRecord.UpdatedAt = record.UpdatedAt;
            }

            // A snapshot far smaller than what is stored is more likely a broken
            // download than half the country's forecourts closing: keep the rows.
            var looksIncomplete = incomingNodeIds.Count < existingByNodeId.Count / 2;

            var staleRecords = existingRecords
                .Where(x => x.NodeId == null
                            || (!looksIncomplete && !incomingNodeIds.Contains(x.NodeId))
                            || existingByNodeId[x.NodeId] != x)
                .ToList();

            if (looksIncomplete)
                Console.WriteLine($"Fuel Finder returned {incomingNodeIds.Count} stations but {existingByNodeId.Count} are stored; not removing missing stations.");

            context.FuelPrices.RemoveRange(staleRecords);

            await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
            await transaction.CommitAsync(cancellationToken).ConfigureAwait(false);

            Console.WriteLine($"Saved {incomingNodeIds.Count} fuel stations, removed {staleRecords.Count} stale records.");
        }
        catch
        {
            await transaction.RollbackAsync(CancellationToken.None).ConfigureAwait(false);
            throw;
        }
    }

    /// <summary>
    /// Applies an incremental price poll to stations already stored. Stations that are
    /// not stored yet are skipped until the next full refresh adds them.
    /// </summary>
    public async Task<int> ApplyPriceUpdates(List<FuelPriceUpdate> updates, CancellationToken cancellationToken = default)
    {
        if (updates.Count == 0)
            return 0;

        await using var context = new DatabaseContext();

        var nodeIds = updates.Select(x => x.NodeId).ToHashSet();
        var recordsByNodeId = context.FuelPrices
            .Where(x => x.NodeId != null && nodeIds.Contains(x.NodeId))
            .ToDictionary(x => x.NodeId!);

        var applied = 0;

        foreach (var update in updates)
        {
            if (!recordsByNodeId.TryGetValue(update.NodeId, out var record))
                continue;

            record.Petrol_E5_Price = update.Petrol_E5_Price ?? record.Petrol_E5_Price;
            record.Petrol_E10_Price = update.Petrol_E10_Price ?? record.Petrol_E10_Price;
            record.Diesel_B7_Price = update.Diesel_B7_Price ?? record.Diesel_B7_Price;

            if (update.UpdatedAt > record.UpdatedAt)
                record.UpdatedAt = update.UpdatedAt;

            applied++;
        }

        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        return applied;
    }

    public FuelFinderSyncStateRecord GetSyncState()
    {
        using var context = new DatabaseContext();

        return context.FuelFinderSyncState.FirstOrDefault(x => x.Identifier == FuelFinderSyncStateRecord.SingletonId)
               ?? new FuelFinderSyncStateRecord();
    }

    public async Task SaveSyncState(FuelFinderSyncStateRecord state, CancellationToken cancellationToken = default)
    {
        await using var context = new DatabaseContext();

        var existing = context.FuelFinderSyncState.FirstOrDefault(x => x.Identifier == FuelFinderSyncStateRecord.SingletonId);

        if (existing == null)
        {
            state.Identifier = FuelFinderSyncStateRecord.SingletonId;
            await context.FuelFinderSyncState.AddAsync(state, cancellationToken).ConfigureAwait(false);
        }
        else
        {
            existing.LastAttemptAt = state.LastAttemptAt;
            existing.LastFullRefreshAt = state.LastFullRefreshAt;
            existing.LastPriceUpdateAt = state.LastPriceUpdateAt;
        }

        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
    }
}
