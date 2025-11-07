/**
 * Utility functions for handling HTML content in text inputs
 */

/**
 * Strip HTML tags from text while preserving basic formatting
 * @param {string} html - HTML string to convert to plain text
 * @returns {string} Plain text with HTML tags removed
 */
export const stripHTML = (html) => {
  if (!html) return '';
  // If it's already plain text (no HTML tags), return as is
  if (!/<[^>]+>/.test(html)) {
    return html.trim();
  }
  
  // Create a temporary div element
  const tmp = document.createElement('div');
  // First, convert block elements to line breaks before parsing
  let processedHtml = html
    .replace(/<br\s*\/?>/gi, '\n') // Convert <br> to line breaks
    .replace(/<\/?(p|div|h[1-6]|li|tr|td|th)[^>]*>/gi, '\n'); // Block elements to line breaks
  
  tmp.innerHTML = processedHtml;
  // Get text content (this automatically strips all HTML tags)
  let text = tmp.textContent || tmp.innerText || '';
  
  // Decode common HTML entities
  text = text.replace(/&nbsp;/g, ' ');
  text = text.replace(/&amp;/g, '&');
  text = text.replace(/&lt;/g, '<');
  text = text.replace(/&gt;/g, '>');
  text = text.replace(/&quot;/g, '"');
  text = text.replace(/&#39;/g, "'");
  text = text.replace(/&apos;/g, "'");
  
  // Clean up excessive whitespace but preserve intentional line breaks
  text = text.replace(/[ \t]+/g, ' '); // Multiple spaces/tabs to single space
  text = text.replace(/\n[ \t]+/g, '\n'); // Remove spaces after line breaks
  text = text.replace(/[ \t]+\n/g, '\n'); // Remove spaces before line breaks
  text = text.replace(/\n{3,}/g, '\n\n'); // Multiple line breaks to double max
  return text.trim();
};

/**
 * Create a paste handler for textareas that strips HTML
 * @param {Function} setValue - State setter function for the textarea value
 * @param {string} currentValue - Current value of the textarea
 * @returns {Function} Paste event handler
 */
export const createPasteHandler = (setValue, currentValue) => {
  return (e) => {
    e.preventDefault();
    const pastedText = e.clipboardData.getData('text/plain');
    // If there's HTML in clipboard, get plain text version
    const htmlData = e.clipboardData.getData('text/html');
    const textToPaste = htmlData ? stripHTML(htmlData) : pastedText;
    
    // Insert at cursor position
    const textarea = e.target;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const newValue = currentValue.substring(0, start) + textToPaste + currentValue.substring(end);
    setValue(newValue);
    
    // Set cursor position after pasted text
    setTimeout(() => {
      textarea.selectionStart = textarea.selectionEnd = start + textToPaste.length;
    }, 0);
  };
};

