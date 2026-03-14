package com.projectcloud.backend.config;

import java.io.InputStream;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Properties;

public final class DbBootstrap {
  private DbBootstrap() {}

  public static void ensureDatabaseExistsFromEnv() {
    Properties appProps = loadApplicationProperties();

    boolean enabled =
        Boolean.parseBoolean(
            firstNonBlank(
                getSetting("APP_DB_AUTO_CREATE", null),
                getSetting("app.db.auto-create", null),
                appProps.getProperty("app.db.auto-create"),
                "true"));

    if (!enabled) {
      return;
    }

    String url =
        firstNonBlank(
            getSetting("APP_DB_URL", null),
            getSetting("SPRING_DATASOURCE_URL", null),
            getSetting("spring.datasource.url", null),
            appProps.getProperty("spring.datasource.url"),
            "jdbc:postgresql://localhost:5432/project_cloud");

    String username =
        firstNonBlank(
            getSetting("APP_DB_USERNAME", null),
            getSetting("SPRING_DATASOURCE_USERNAME", null),
            getSetting("spring.datasource.username", null),
            appProps.getProperty("spring.datasource.username"),
            "root");

    String password =
        firstNonBlank(
            getSetting("APP_DB_PASSWORD", null),
            getSetting("SPRING_DATASOURCE_PASSWORD", null),
            getSetting("spring.datasource.password", null),
            appProps.getProperty("spring.datasource.password"),
            "root");

    String adminDb =
        firstNonBlank(
            getSetting("APP_DB_ADMIN_DB", null),
            getSetting("app.db.admin-db", null),
            appProps.getProperty("app.db.admin-db"),
            "postgres");

    String adminUsername =
        firstNonBlank(
            getSetting("APP_DB_ADMIN_USERNAME", null),
            getSetting("app.db.admin-username", null),
            appProps.getProperty("app.db.admin-username"),
            username);

    String adminPassword =
        firstNonBlank(
            getSetting("APP_DB_ADMIN_PASSWORD", null),
            getSetting("app.db.admin-password", null),
            appProps.getProperty("app.db.admin-password"),
            password);

    // Don't print secrets.
    System.err.println("[db] bootstrap url=" + url + " user=" + username);

    ensureDatabaseExists(url, username, password, adminDb, adminUsername, adminPassword);
  }

  static void ensureDatabaseExists(
      String jdbcUrl,
      String appUsername,
      String appPassword,
      String adminDb,
      String adminUsername,
      String adminPassword) {
    String dbName = extractDbName(jdbcUrl);
    if (dbName == null || dbName.isBlank()) {
      return;
    }

    // Try connecting to the target DB first.
    try (Connection ignored = open(jdbcUrl, appUsername, appPassword)) {
      return;
    } catch (SQLException ex) {
      String state = ex.getSQLState();

      // 3D000 = invalid_catalog_name (database does not exist)
      if ("3D000".equals(state)) {
        // proceed to create
      } else if ("28P01".equals(state)) {
        throw new IllegalStateException(
            "Database authentication failed for user '" + appUsername + "'. "
                + "Check spring.datasource.username/password (or APP_DB_USERNAME/APP_DB_PASSWORD).",
            ex);
      } else {
        // other errors (host down, TLS, etc.) -> let Spring handle during startup
        return;
      }
    }

    if (!isSafeIdentifier(dbName)) {
      throw new IllegalStateException("Refusing to auto-create database with unsafe name: " + dbName);
    }

    String adminUrl = replaceDbName(jdbcUrl, adminDb);

    try (Connection conn = open(adminUrl, adminUsername, adminPassword);
        Statement st = conn.createStatement()) {
      st.execute("CREATE DATABASE \"" + dbName + "\"");
      System.err.println("[db] created database: " + dbName);
    } catch (SQLException ex) {
      throw new IllegalStateException(
          "Failed to auto-create database '" + dbName + "'. "
              + "Ensure the admin user has CREATEDB permission (or create it manually).",
          ex);
    }
  }

  private static Connection open(String jdbcUrl, String username, String password) throws SQLException {
    Properties props = new Properties();
    props.setProperty("user", username);
    props.setProperty("password", password);
    return DriverManager.getConnection(jdbcUrl, props);
  }

  private static String getSetting(String key, String def) {
    String env = System.getenv(key);
    if (env != null) {
      return env;
    }
    String sys = System.getProperty(key);
    return sys == null ? def : sys;
  }

  private static String firstNonBlank(String... values) {
    for (String v : values) {
      if (v != null && !v.isBlank()) {
        return v;
      }
    }
    return null;
  }

  private static boolean isSafeIdentifier(String name) {
    // keep it strict to avoid SQL injection in CREATE DATABASE
    return name.matches("[A-Za-z0-9_]{1,63}");
  }

  private static String extractDbName(String jdbcUrl) {
    String prefix = "jdbc:postgresql://";
    int idx = jdbcUrl.indexOf(prefix);
    if (idx < 0) return null;

    int slash = jdbcUrl.indexOf('/', idx + prefix.length());
    if (slash < 0) return null;

    int end = jdbcUrl.indexOf('?', slash + 1);
    if (end < 0) end = jdbcUrl.length();

    if (slash + 1 >= end) return null;
    return jdbcUrl.substring(slash + 1, end);
  }

  private static String replaceDbName(String jdbcUrl, String newDb) {
    String prefix = "jdbc:postgresql://";
    int idx = jdbcUrl.indexOf(prefix);
    if (idx < 0) return jdbcUrl;

    int slash = jdbcUrl.indexOf('/', idx + prefix.length());
    if (slash < 0) return jdbcUrl;

    int end = jdbcUrl.indexOf('?', slash + 1);
    if (end < 0) end = jdbcUrl.length();

    return jdbcUrl.substring(0, slash + 1) + newDb + jdbcUrl.substring(end);
  }

  private static Properties loadApplicationProperties() {
    Properties props = new Properties();
    try (InputStream in = DbBootstrap.class.getClassLoader().getResourceAsStream("application.properties")) {
      if (in != null) {
        props.load(in);
      }
    } catch (Exception ignored) {
    }
    return props;
  }
}