using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Krikbuzz.API.Migrations
{
    /// <inheritdoc />
    public partial class AddPredictionBucketAndInnings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Bucket",
                table: "Predictions",
                type: "TEXT",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "Innings",
                table: "Predictions",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Bucket",
                table: "Predictions");

            migrationBuilder.DropColumn(
                name: "Innings",
                table: "Predictions");
        }
    }
}
