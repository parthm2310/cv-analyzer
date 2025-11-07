import mammoth from 'mammoth';
import { createRequire } from 'module';
import fs from 'fs';

const require = createRequire(import.meta.url);
const { PdfReader } = require('pdfreader');

const parsePDF = (filePath) => {
  return new Promise((resolve, reject) => {
    let text = '';

    new PdfReader().parseFileItems(filePath, (err, item) => {
      if (err) {
        reject(err);
      } else if (!item) {
        // End of file
        resolve(text);
      } else if (item.text) {
        text += item.text + ' ';
      }
    });
  });
};

export const parseResume = async (filePath, mimetype) => {
  try {
    let text = '';

    if (mimetype === 'application/pdf') {
      text = await parsePDF(filePath);
    } else if (mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
               mimetype === 'application/msword') {
      const result = await mammoth.extractRawText({ path: filePath });
      text = result.value;
    } else {
      throw new Error('Unsupported file format');
    }

    return text;
  } catch (error) {
    console.error('Error parsing resume:', error);
    throw error;
  }
};
