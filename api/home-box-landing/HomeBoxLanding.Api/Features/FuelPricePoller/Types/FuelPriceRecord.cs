using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace HomeBoxLanding.Api.Features.FuelPricePoller.Types;

[Index(nameof(NodeId), IsUnique = true)]
public class FuelPriceRecord
{
    [Key]
    public Guid Identifier { get; set; }
    // The Fuel Finder station id; trading names are not unique.
    public string? NodeId { get; set; }
    public string? Name { get; set; }
    public string? Address { get; set; }
    public string? Postcode { get; set; }
    public DateTime UpdatedAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public string? Brand { get; set; }
    public FuelProvider Provider { get; set; }
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    
    // ReSharper disable once InconsistentNaming
    public double? Petrol_E5_Price { get; set; }
    // ReSharper disable once InconsistentNaming
    public double? Petrol_E10_Price { get; set; }
    // ReSharper disable once InconsistentNaming
    public double? Diesel_B7_Price { get; set; }
}