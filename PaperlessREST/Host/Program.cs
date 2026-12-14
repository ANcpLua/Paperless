using DotNetEnv.Configuration;
using PaperlessREST.Host.Extensions;
using System.Reflection;

namespace PaperlessREST.Host;

/// <summary>
///     Application entry point for the PaperlessREST API.
/// </summary>
/// <remarks>
///     Excluded from coverage because async Main generates a state machine with unreachable
///     branches for sync/async completion. The actual middleware pipeline and service wiring
///     is tested via integration tests using WebApplicationFactory.
/// </remarks>
[ExcludeFromCodeCoverage(Justification =
	"Async Main - state machine generates unreachable branches; middleware pipeline tested via integration tests")]
public class Program
{
	public static async Task Main(string[] args)
	{
		var builder = WebApplication.CreateBuilder(args);

		// The build runs this entry point to write openapi/paperless.json (GetDocument.Insider). That run needs
		// the endpoints only: it reads the local defaults from .env.example and skips the database, bucket and jobs.
		var writesOpenApiDocument = Assembly.GetEntryAssembly()?.GetName().Name == "GetDocument.Insider";

		if (writesOpenApiDocument)
		{
			builder.Configuration.AddDotNetEnv("../.env.example", LoadOptions.NoEnvVars());
		}

		builder.AddDependencies();

		if (writesOpenApiDocument)
		{
			// The RabbitMQ listeners, the topology setup and the Hangfire server connect when the host starts.
			var connectingServices = builder.Services
				.Where(static service => service.ServiceType == typeof(IHostedService) &&
				                         service.ImplementationType?.Namespace?.StartsWith(
					                         "Microsoft.AspNetCore", StringComparison.Ordinal) != true)
				.ToList();

			foreach (var service in connectingServices)
			{
				builder.Services.Remove(service);
			}
		}
		TypeAdapterConfig.GlobalSettings.Scan(Assembly.GetExecutingAssembly());

		var app = builder.Build();

		app.ConfigureMiddleware();

		if (!writesOpenApiDocument)
		{
			await app.InitializeApplicationAsync();
		}

		app.MapEndpoints();

		await app.RunAsync();
	}
}
