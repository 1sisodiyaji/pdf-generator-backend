const { errorResponse, successResponse } = require('../config/commonFunction');
const logger = require('../config/logger');
const PdfConverter = require('../services/Pdf.service');

exports.CreatePdf = async (req, res) => {
  try {
    const { html } = req.body;
    if (!html) {
      return errorResponse(res, 'Html is not there please send that one', null, 401);
    }
    const pdfBuffer = await PdfConverter(html);
    logger.info("Successfully Generated the Pdf")
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="generated.pdf"',
      'Content-Length': pdfBuffer.length,
    });

    res.end(pdfBuffer);
  } catch (error) {
    logger.error(`Failed to generate PDF. ${error.message}`);
    return errorResponse(res, 'Failed to generate PDF', error, 500);
  }
};
