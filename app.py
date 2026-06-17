import os
import re
import html
import logging
import requests
import xml.etree.ElementTree as ET
from flask import Flask, render_template, jsonify, request
from datetime import datetime

app = Flask(__name__)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_FILE = "feed_cache.json"
FALLBACK_XML = "bigquery-release-notes.xml"

# Atom Feed XML namespace
NS = {'atom': 'http://www.w3.org/2005/Atom'}

def clean_html(html_content):
    """Strip HTML tags and unescape content to create plain text suitable for tweeting."""
    # Unescape HTML entities first
    text = html.unescape(html_content)
    # Replace paragraphs and breaks with newlines to preserve separation
    text = re.sub(r'</p>|<br\s*/?>', '\n', text)
    # Strip all other HTML tags
    text = re.sub(r'<[^>]+>', '', text)
    # Normalize whitespaces and linebreaks
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def parse_xml_text(xml_text):
    """Parse XML feed text into structured dictionary format."""
    root = ET.fromstring(xml_text)
    entries = []
    
    for entry in root.findall('atom:entry', NS):
        title = entry.find('atom:title', NS).text.strip()
        updated = entry.find('atom:updated', NS).text.strip()
        
        # Link extraction
        link_elem = entry.find('atom:link[@rel="alternate"]', NS)
        if link_elem is None:
            link_elem = entry.find('atom:link', NS)
        link = link_elem.attrib.get('href', '').strip() if link_elem is not None else ""
        
        content_elem = entry.find('atom:content', NS)
        content_html = content_elem.text if content_elem is not None else ""
        
        items = []
        if content_html:
            # Split items by <h3> tag
            parts = re.split(r'<h3>(.*?)</h3>', content_html)
            if len(parts) > 1:
                for i in range(1, len(parts), 2):
                    item_type = parts[i].strip()
                    item_body = parts[i+1].strip() if i+1 < len(parts) else ""
                    plain_text = clean_html(item_body)
                    
                    # Generate a unique key for selection
                    item_id = f"{title.replace(' ', '_')}_{i//2}"
                    items.append({
                        "id": item_id,
                        "type": item_type,
                        "body_html": item_body,
                        "body_text": plain_text
                    })
            else:
                plain_text = clean_html(content_html)
                items.append({
                    "id": f"{title.replace(' ', '_')}_0",
                    "type": "Update",
                    "body_html": content_html.strip(),
                    "body_text": plain_text
                })
        
        entries.append({
            "date": title,
            "updated": updated,
            "link": link,
            "items": items
        })
    return entries

def load_cache():
    """Load cached feed data from local JSON cache."""
    import json
    if os.path.exists(CACHE_FILE):
        try:
            with open(CACHE_FILE, 'r', encoding='utf-8') as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Error reading cache: {e}")
    return None

def save_cache(data, source="network"):
    """Save parsed feed data to local JSON cache with timestamp."""
    import json
    cache_data = {
        "last_fetched": datetime.now().isoformat(),
        "source": source,
        "entries": data
    }
    try:
        with open(CACHE_FILE, 'w', encoding='utf-8') as f:
            json.dump(cache_data, f, indent=2, ensure_ascii=False)
    except Exception as e:
        logger.error(f"Error writing cache: {e}")
    return cache_data

@app.route('/')
def index():
    """Serve the web application frontend."""
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    """API endpoint to get parsed release notes."""
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    cache = load_cache()
    
    # If not forcing refresh and cache exists, return it
    if not force_refresh and cache:
        logger.info("Serving release notes from cache")
        return jsonify(cache)
        
    # Otherwise, try to fetch from network
    try:
        logger.info(f"Fetching release notes from: {FEED_URL}")
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
        
        parsed_entries = parse_xml_text(response.text)
        cache_data = save_cache(parsed_entries, source="network")
        return jsonify(cache_data)
        
    except Exception as e:
        logger.error(f"Error fetching from network: {e}")
        # Network failed. Try to read existing cache
        if cache:
            cache["error_msg"] = "Could not fetch fresh data. Showing cached data."
            return jsonify(cache), 200
        
        # If cache doesn't exist, try local fallback XML
        if os.path.exists(FALLBACK_XML):
            try:
                logger.info("Cache empty, reading from local fallback XML")
                with open(FALLBACK_XML, 'r', encoding='utf-8') as f:
                    xml_text = f.read()
                parsed_entries = parse_xml_text(xml_text)
                cache_data = save_cache(parsed_entries, source="local_fallback")
                cache_data["error_msg"] = "Could not fetch fresh data. Using local seed data."
                return jsonify(cache_data)
            except Exception as fe:
                logger.error(f"Error reading fallback XML: {fe}")
                
        return jsonify({
            "error": "Failed to fetch release notes and no cached data is available.",
            "details": str(e)
        }), 500

if __name__ == '__main__':
    # Run server locally on 5000
    app.run(host='127.0.0.1', port=5000, debug=True)
