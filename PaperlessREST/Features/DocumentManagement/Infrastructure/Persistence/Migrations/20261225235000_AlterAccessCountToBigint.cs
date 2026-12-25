#nullable disable

using Microsoft.EntityFrameworkCore.Migrations;

namespace PaperlessREST.Features.DocumentManagement.Infrastructure.Persistence.Migrations
{
    public partial class AlterAccessCountToBigint : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<long>(
                name: "access_count",
                table: "daily_document_access",
                type: "bigint",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "integer");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<int>(
                name: "access_count",
                table: "daily_document_access",
                type: "integer",
                nullable: false,
                oldClrType: typeof(long),
                oldType: "bigint");
        }
    }
}
