package com.projectcloud.backend;

import com.projectcloud.backend.config.DbBootstrap;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@ConfigurationPropertiesScan
@EnableScheduling
public class BackendApplication {
  public static void main(String[] args) {
    DbBootstrap.ensureDatabaseExistsFromEnv();
    SpringApplication.run(BackendApplication.class, args);
  }
}