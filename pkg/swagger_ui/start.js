// Starts Swagger UI. The page says where the document is in this script's data-document, so the
// page holds no script of its own and can forbid inline ones.
window.SwaggerUIBundle({
  url: document.currentScript.dataset.document,
  dom_id: '#swagger-ui',
  deepLinking: true,
  // Swagger UI would otherwise send the document's address to validator.swagger.io.
  validatorUrl: null,
})
