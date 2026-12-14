namespace Paperless.TestSupport;

/// <summary>
///     Factory methods producing configured-but-unstarted Testcontainers.
///     Centralizes image defaults (overridable via env vars) and the
///     Elasticsearch TLS wait-strategy fix that both fixtures previously duplicated.
/// </summary>
public static class TestContainers
{
	private const string DefaultPostgresImage = "postgres:17-alpine@sha256:69bacad2d537e24ac7f3e54cf875c3f0c2e8a985a40db3f63d27ab777748cd67";
	private const string DefaultRabbitmqImage = "rabbitmq:4.4.1-management@sha256:73dca939cbad888a3111f3db20800f1d30d6c66cae55339423bbfa4e7a425fb7";
	private const string DefaultMinioImage = "pgsty/minio:RELEASE.2026-08-04T00-00-00Z@sha256:b6bfe7239bfc83fb90d31612d9704d86039dd714f7904b3f1ad68f211e602372";

	private const string DefaultElasticsearchImage =
		"docker.elastic.co/elasticsearch/elasticsearch:9.1.3@sha256:d620e80b7222e32eff42ac0fc614a0a5753f6ce9859df33b9ddea49c3bf5fb01";

	public static PostgreSqlContainer Postgres() =>
		new PostgreSqlBuilder(TestEnv.Image("POSTGRES_IMAGE", DefaultPostgresImage))
			.WithWaitStrategy(Wait.ForUnixContainer()
				.UntilMessageIsLogged("database system is ready to accept connections"))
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
