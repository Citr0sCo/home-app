using System;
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

        migrationBuilder.CreateTable(
            name: "FuelFinderSyncState",
            columns: table => new
            {
                Identifier = table.Column<int>(type: "INTEGER", nullable: false),
                LastAttemptAt = table.Column<DateTime>(type: "TEXT", nullable: true),
                LastFullRefreshAt = table.Column<DateTime>(type: "TEXT", nullable: true),
                LastPriceUpdateAt = table.Column<DateTime>(type: "TEXT", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_FuelFinderSyncState", x => x.Identifier);
            });
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "FuelFinderSyncState");

        migrationBuilder.DropIndex(
            name: "IX_FuelPrices_NodeId",
            table: "FuelPrices");

        migrationBuilder.DropColumn(
            name: "NodeId",
            table: "FuelPrices");
    }
}
