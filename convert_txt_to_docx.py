#!/usr/bin/env python3
"""
Convert text resume files to DOCX format
"""
import os
from pathlib import Path

try:
    from docx import Document
    from docx.shared import Pt
except ImportError:
    print("Installing python-docx...")
    import subprocess
    subprocess.check_call(["pip", "install", "python-docx"])
    from docx import Document
    from docx.shared import Pt

def convert_txt_to_docx(txt_file_path, docx_file_path):
    """Convert a text file to DOCX format"""
    # Read the text file
    with open(txt_file_path, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # Create a new Document
    doc = Document()
    
    # Set default font
    style = doc.styles['Normal']
    font = style.font
    font.name = 'Calibri'
    font.size = Pt(11)
    
    # Split content into lines and add to document
    lines = content.split('\n')
    for line in lines:
        if line.strip():  # Add non-empty lines
            doc.add_paragraph(line.strip())
        else:  # Add empty paragraph for blank lines
            doc.add_paragraph()
    
    # Save the document
    doc.save(docx_file_path)
    print(f"Converted: {txt_file_path} -> {docx_file_path}")

def main():
    """Convert all .txt files in training-resumes directory to .docx (recursively)"""
    training_dir = Path("training-resumes")
    
    if not training_dir.exists():
        print(f"Error: Directory {training_dir} does not exist")
        return
    
    # Find all .txt files recursively (excluding README.md)
    txt_files = list(training_dir.rglob("*.txt"))
    # Filter out README.md files
    txt_files = [f for f in txt_files if f.name != "README.md"]
    
    if not txt_files:
        print("No .txt files found in training-resumes directory")
        return
    
    print(f"Found {len(txt_files)} .txt files to convert\n")
    
    # Convert each .txt file to .docx
    converted_count = 0
    for txt_file in txt_files:
        docx_file = txt_file.with_suffix('.docx')
        try:
            convert_txt_to_docx(txt_file, docx_file)
            converted_count += 1
        except Exception as e:
            print(f"Error converting {txt_file}: {e}")
    
    print(f"\nConversion complete! Converted {converted_count} files to DOCX format")

if __name__ == "__main__":
    main()
