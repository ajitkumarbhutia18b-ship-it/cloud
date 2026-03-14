package com.projectcloud.backend.web;

import com.projectcloud.backend.model.StoredFile;
import com.projectcloud.backend.security.UserPrincipal;
import com.projectcloud.backend.service.FileStorageService;
import com.projectcloud.backend.web.dto.FileDto;
import java.net.MalformedURLException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import java.util.UUID;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/files")
public class FilesController {
  private final FileStorageService fileStorageService;

  public FilesController(FileStorageService fileStorageService) {
    this.fileStorageService = fileStorageService;
  }

  @GetMapping
  public List<FileDto> list(Authentication auth) {
    UserPrincipal principal = (UserPrincipal) auth.getPrincipal();
    return fileStorageService.list(principal.id()).stream().map(FileDto::from).toList();
  }

  @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public FileDto upload(@RequestParam("file") MultipartFile file, Authentication auth) {
    UserPrincipal principal = (UserPrincipal) auth.getPrincipal();
    StoredFile stored = fileStorageService.store(principal.id(), file);
    return FileDto.from(stored);
  }

  @GetMapping("/{id}/content")
  public ResponseEntity<Resource> content(@PathVariable("id") UUID id, Authentication auth)
      throws MalformedURLException {
    return buildFileResponse(id, auth, false);
  }

  @GetMapping("/{id}/download")
  public ResponseEntity<Resource> download(@PathVariable("id") UUID id, Authentication auth)
      throws MalformedURLException {
    return buildFileResponse(id, auth, true);
  }

  @DeleteMapping("/{id}")
  public ResponseEntity<?> delete(@PathVariable("id") UUID id, Authentication auth) {
    UserPrincipal principal = (UserPrincipal) auth.getPrincipal();
    fileStorageService.delete(principal.id(), id);
    return ResponseEntity.noContent().build();
  }

  private ResponseEntity<Resource> buildFileResponse(UUID id, Authentication auth, boolean asAttachment)
      throws MalformedURLException {
    UserPrincipal principal = (UserPrincipal) auth.getPrincipal();
    StoredFile stored = fileStorageService.requireOwnedFile(principal.id(), id);
    var path = fileStorageService.resolvePath(principal.id(), stored);

    Resource resource = new UrlResource(path.toUri());
    if (!resource.exists() || !resource.isReadable()) {
      return ResponseEntity.notFound().build();
    }

    MediaType contentType = MediaType.APPLICATION_OCTET_STREAM;
    try {
      String probed = Files.probeContentType(path);
      if (probed != null && !probed.isBlank()) {
        contentType = MediaType.parseMediaType(probed);
      }
    } catch (Exception ignored) {
    }

    ContentDisposition disposition =
        (asAttachment ? ContentDisposition.attachment() : ContentDisposition.inline())
            .filename(stored.getOriginalName(), StandardCharsets.UTF_8)
            .build();

    return ResponseEntity.ok()
        .contentType(contentType)
        .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
        .contentLength(stored.getSizeBytes())
        .body(resource);
  }
}