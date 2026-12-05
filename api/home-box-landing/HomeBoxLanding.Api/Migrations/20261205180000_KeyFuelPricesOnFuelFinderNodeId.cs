using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HomeBoxLanding.Api.Migrations;

public partial class KeyFuelPricesOnFuelFinderNodeId : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        // Existing rows were keyed by retailer site id or by trading name and can never
        // be matched to a Fuel Finder station again, so they would only ever serve stale
        // prices. The poller runs on startup and refills the table from Fuel Finder.
        migrationBuilder.Sql("DELETE FROM \"FuelPrices\";");

        migrationBuilder.AddColumn<string>(
            name: "NodeId",
            table: "FuelPrices",
            type: "TEXT",
            nullable: true);

        migrationBuilder.CreateIndex(
            name: "IX_FuelPrices_NodeId",
            table: "FuelPrices",
            column: "NodeId",
            unique: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_FuelPrices_NodeId",
            table: "FuelPrices");

        migrationBuilder.DropColumn(
            name: "NodeId",
            table: "FuelPrices");
    }
}
