namespace Paperless.TestSupport;

/// <summary>
///     Factory methods producing configured-but-unstarted Testcontainers.
///     Centralizes image defaults (overridable via env vars) and the
///     Elasticsearch TLS wait-strategy fix that both fixtures previously duplicated.
/// </summary>
public static class TestContainers
{
	private const string DefaultPostgresImage = "postgres:19-alpine@sha256:6b82e2d3451fb17269ec8993e3aaad8e02f8d729c8c207a0a3cb83a3e938b6b8";
	private const string DefaultRabbitmqImage = "rabbitmq:4.4.2-management@sha256:55a4d0c7057da93a9888eaba861745a673c863b6fd161e2bb01f0de4802c1df5";
	private const string DefaultMinioImage = "pgsty/minio:RELEASE.2026-08-04T00-00-00Z@sha256:b6bfe7239bfc83fb90d31612d9704d86039dd714f7904b3f1ad68f211e602372";

	private const string DefaultElasticsearchImage =
		"docker.elastic.co/elasticsearch/elasticsearch:9.6.0@sha256:af6b869f3145a0f58406a780a6a212e50f54ab52f7eee94b402790d45858cb17";

	// Rely on PostgreSqlBuilder's built-in pg_isready (--host localhost) wait strategy:
	// UntilMessageIsLogged("database system is ready to accept connections") matches the temporary
	// initdb server before entrypoint restarts Postgres, racing DatabaseFixture.MigrateAsync() into EOF.
	public static PostgreSqlContainer Postgres() =>
		new PostgreSqlBuilder(TestEnv.Image("POSTGRES_IMAGE", DefaultPostgresImage))
			.Build();

	public static RabbitMqContainer RabbitMq() =>
		new RabbitMqBuilder(TestEnv.Image("RABBITMQ_IMAGE", DefaultRabbitmqImage))
			.Build();

	public static MinioContainer Minio() =>
		new MinioBuilder(TestEnv.Image("MINIO_IMAGE", DefaultMinioImage))
			.Build();

	public static ElasticsearchContainer Elasticsearch() =>
		new ElasticsearchBuilder(TestEnv.Image("ELASTIC_IMAGE", DefaultElasticsearchImage))
			.WithEnvironment("discovery.type", "single-node")
			.WithEnvironment("xpack.security.enabled", "false")
			// Required so Testcontainers' ElasticsearchConfiguration.TlsEnabled evaluates to false
			// (it AND-s xpack.security.enabled with xpack.security.http.ssl.enabled). Without this,
			// the built-in wait strategy probes HTTPS while ES listens on plain HTTP, and hangs.
			.WithEnvironment("xpack.security.http.ssl.enabled", "false")
			.WithEnvironment("ES_JAVA_OPTS", "-Xms512m -Xmx512m")
			.WithEnvironment("bootstrap.memory_lock", "false")
			.Build();
}
