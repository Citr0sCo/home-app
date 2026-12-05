using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace HomeBoxLanding.Api.Features.FuelPricePoller.Types;

/// <summary>
/// Single-row table recording when Fuel Finder was last polled, so restarts and
/// deploys do not cause extra API calls.
/// </summary>
public class FuelFinderSyncStateRecord
{
    public const int SingletonId = 1;

    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.None)]
    public int Identifier { get; set; } = SingletonId;
    // When a poll last started, whether or not it succeeded.
    public DateTime? LastAttemptAt { get; set; }
    // When the full station and price lists were last downloaded successfully.
    public DateTime? LastFullRefreshAt { get; set; }
    // Start of the last successful poll; incremental polls ask for changes since then.
    public DateTime? LastPriceUpdateAt { get; set; }
}
