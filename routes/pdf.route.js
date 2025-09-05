const router = require('express').Router();
const pdfController = require('../controller/pdf.controlller');

router.post('/create', pdfController.CreatePdf);

module.exports = router;
