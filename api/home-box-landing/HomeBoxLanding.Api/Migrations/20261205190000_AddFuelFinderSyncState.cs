using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HomeBoxLanding.Api.Migrations;

public partial class AddFuelFinderSyncState : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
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
    }
}
