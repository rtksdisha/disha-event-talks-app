// Application State Management
const state = {
    entries: [],          // Parsed entries from backend
    filteredItems: [],    // Currently filtered items
    selectedItem: null,   // Currently selected release note item
    activeFilter: 'all',  // 'all', 'Feature', 'Announcement', 'Issue', 'Deprecated'
    searchTerm: '',       // Search input text
    includeHashtags: true,
    includeLink: true,
    lastFetched: null
};

// DOM Cache
const dom = {
    refreshBtn: document.getElementById('refreshBtn'),
    refreshSpinner: document.getElementById('refreshSpinner'),
    statusDot: document.getElementById('statusDot'),
    statusText: document.getElementById('statusText'),
    searchBar: document.getElementById('searchBar'),
    clearSearch: document.getElementById('clearSearch'),
    filterPills: document.querySelectorAll('.filter-pill'),
    feedContent: document.getElementById('feedContent'),
    feedLoading: document.getElementById('feedLoading'),
    feedEmpty: document.getElementById('feedEmpty'),
    
    // Composer elements
    composerPlaceholder: document.getElementById('composerPlaceholder'),
    composerBody: document.getElementById('composerBody'),
    metaBadge: document.getElementById('metaBadge'),
    metaDate: document.getElementById('metaDate'),
    tweetText: document.getElementById('tweetText'),
    toggleHashtags: document.getElementById('toggleHashtags'),
    toggleLink: document.getElementById('toggleLink'),
    progressRing: document.getElementById('progressRing'),
    charCount: document.getElementById('charCount'),
    mockTweetText: document.getElementById('mockTweetText'),
    mockLinkPreview: document.getElementById('mockLinkPreview'),
    mockLinkTitle: document.getElementById('mockLinkTitle'),
    tweetBtn: document.getElementById('tweetBtn'),
    copyBtn: document.getElementById('copyBtn'),
    toastContainer: document.getElementById('toastContainer')
};

// Circle progress ring configuration
const RING_RADIUS = 14;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

// Initialize circular progress ring
if (dom.progressRing) {
    dom.progressRing.style.strokeDasharray = `${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`;
    dom.progressRing.style.strokeDashoffset = RING_CIRCUMFERENCE;
}

// -------------------------------------------------------------
// EVENT LISTENERS
// -------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
    // Initial fetch
    fetchReleaseNotes(false);
    
    // Refresh feed
    dom.refreshBtn.addEventListener('click', () => {
        fetchReleaseNotes(true);
    });
    
    // Search input
    dom.searchBar.addEventListener('input', (e) => {
        state.searchTerm = e.target.value.toLowerCase().trim();
        dom.clearSearch.style.display = state.searchTerm ? 'block' : 'none';
        applyFilters();
    });
    
    // Clear search
    dom.clearSearch.addEventListener('click', () => {
        dom.searchBar.value = '';
        state.searchTerm = '';
        dom.clearSearch.style.display = 'none';
        applyFilters();
        dom.searchBar.focus();
    });
    
    // Category pills filter
    dom.filterPills.forEach(pill => {
        pill.addEventListener('click', () => {
            dom.filterPills.forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            state.activeFilter = pill.getAttribute('data-type');
            applyFilters();
        });
    });
    
    // Composer text inputs and updates
    dom.tweetText.addEventListener('input', () => {
        updateMockPreview();
        updateCharCount();
    });
    
    // Hashtags toggle
    dom.toggleHashtags.addEventListener('change', (e) => {
        state.includeHashtags = e.target.checked;
        regenerateDefaultTweet();
    });
    
    // Link toggle
    dom.toggleLink.addEventListener('change', (e) => {
        state.includeLink = e.target.checked;
        dom.mockLinkPreview.style.opacity = state.includeLink ? '1' : '0.4';
        regenerateDefaultTweet();
    });
    
    // Post on X button
    dom.tweetBtn.addEventListener('click', () => {
        if (!state.selectedItem) return;
        const text = dom.tweetText.value.trim();
        if (text.length === 0 || text.length > 280) {
            showToast('Tweet content must be between 1 and 280 characters', 'error');
            return;
        }
        
        // Open X web intent
        const xUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(xUrl, '_blank', 'noopener,noreferrer');
        showToast('Redirected to X / Twitter!', 'success');
    });
    
    // Copy Text button
    dom.copyBtn.addEventListener('click', () => {
        const text = dom.tweetText.value.trim();
        if (!text) return;
        
        navigator.clipboard.writeText(text)
            .then(() => {
                showToast('Tweet copied to clipboard!', 'success');
            })
            .catch(err => {
                showToast('Failed to copy text', 'error');
                console.error(err);
            });
    });
});

// -------------------------------------------------------------
// API CALLS
// -------------------------------------------------------------
async function fetchReleaseNotes(forceRefresh = false) {
    // Start loading state
    dom.refreshSpinner.classList.add('spin');
    dom.refreshBtn.disabled = true;
    
    if (forceRefresh) {
        dom.statusDot.className = 'status-dot orange';
        dom.statusText.textContent = 'Syncing...';
        showToast('Refreshing BigQuery release notes...', 'info');
    }
    
    // Show spinner if feed list is empty
    const isEmpty = dom.feedContent.querySelectorAll('.date-group').length === 0;
    if (isEmpty) {
        dom.feedLoading.style.display = 'flex';
        dom.feedEmpty.style.display = 'none';
    }
    
    try {
        const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        state.entries = data.entries || [];
        state.lastFetched = data.last_fetched;
        
        // Handle error status inside response
        if (data.error_msg) {
            showToast(data.error_msg, 'error');
            dom.statusDot.className = 'status-dot red';
            dom.statusText.textContent = 'Sync error (Cached fallback)';
        } else {
            dom.statusDot.className = 'status-dot green';
            const fetchTime = new Date(data.last_fetched).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
            dom.statusText.textContent = `Synced at ${fetchTime}`;
            if (forceRefresh) {
                showToast('Feed successfully updated!', 'success');
            }
        }
        
        applyFilters();
        
    } catch (error) {
        console.error("Error fetching release notes:", error);
        dom.statusDot.className = 'status-dot red';
        dom.statusText.textContent = 'Connection failed';
        showToast('Could not fetch release notes. Check backend server.', 'error');
        
        // Hide loading
        dom.feedLoading.style.display = 'none';
        if (isEmpty) {
            dom.feedEmpty.style.display = 'flex';
        }
    } finally {
        dom.refreshSpinner.classList.remove('spin');
        dom.refreshBtn.disabled = false;
    }
}

// -------------------------------------------------------------
// FILTERING & RENDERING
// -------------------------------------------------------------
function applyFilters() {
    dom.feedLoading.style.display = 'none';
    
    // Clear dynamic cards
    const existingGroups = dom.feedContent.querySelectorAll('.date-group');
    existingGroups.forEach(g => g.remove());
    
    let renderedCount = 0;
    
    // Loop through each date entry
    state.entries.forEach(entry => {
        // Filter items in the entry
        const matchingItems = entry.items.filter(item => {
            const matchesType = state.activeFilter === 'all' || item.type.toLowerCase() === state.activeFilter.toLowerCase();
            const matchesSearch = !state.searchTerm || 
                                  item.body_text.toLowerCase().includes(state.searchTerm) || 
                                  item.type.toLowerCase().includes(state.searchTerm) ||
                                  entry.date.toLowerCase().includes(state.searchTerm);
            return matchesType && matchesSearch;
        });
        
        if (matchingItems.length > 0) {
            // Render this date group
            renderDateGroup(entry.date, matchingItems, entry.link);
            renderedCount += matchingItems.length;
        }
    });
    
    // Handle empty states
    if (renderedCount === 0) {
        dom.feedEmpty.style.display = 'flex';
    } else {
        dom.feedEmpty.style.display = 'none';
    }
    
    // Restore selection border if item still exists in DOM
    if (state.selectedItem) {
        const activeCard = document.getElementById(`card_${state.selectedItem.item.id}`);
        if (activeCard) {
            activeCard.classList.add('selected');
        }
    }
}

function renderDateGroup(dateStr, items, link) {
    const groupDiv = document.createElement('div');
    groupDiv.className = 'date-group';
    
    const header = document.createElement('div');
    header.className = 'date-group-header';
    header.innerHTML = `<i class="fa-regular fa-calendar"></i> <span>${dateStr}</span>`;
    groupDiv.appendChild(header);
    
    items.forEach(item => {
        const card = document.createElement('div');
        card.className = 'update-card';
        card.id = `card_${item.id}`;
        card.style.setProperty('--tag-color', getTagColor(item.type));
        
        // Render Header
        const cardHeader = document.createElement('div');
        cardHeader.className = 'update-card-header';
        cardHeader.innerHTML = `
            <span class="tag-badge ${item.type.toLowerCase()}">${item.type}</span>
            <span class="update-card-date">${dateStr}</span>
        `;
        card.appendChild(cardHeader);
        
        // Render Body
        const cardBody = document.createElement('div');
        cardBody.className = 'update-card-body';
        cardBody.innerHTML = item.body_html;
        card.appendChild(cardBody);
        
        // Render Footer
        const cardFooter = document.createElement('div');
        cardFooter.className = 'update-card-footer';
        
        const cardLink = document.createElement('a');
        cardLink.href = link;
        cardLink.target = '_blank';
        cardLink.className = 'card-link';
        cardLink.innerHTML = `<span>Official notes</span> <i class="fa-solid fa-arrow-up-right-from-square"></i>`;
        cardFooter.appendChild(cardLink);
        
        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'card-actions';
        
        const tweetBtn = document.createElement('button');
        tweetBtn.className = 'btn btn-action-tweet btn-sm';
        tweetBtn.innerHTML = `<i class="fa-regular fa-pen-to-square"></i> Draft Tweet`;
        
        // Select Click handler
        tweetBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            selectReleaseItem(item, dateStr, link);
        });
        card.addEventListener('click', () => {
            selectReleaseItem(item, dateStr, link);
        });
        
        actionsDiv.appendChild(tweetBtn);
        cardFooter.appendChild(actionsDiv);
        card.appendChild(cardFooter);
        
        groupDiv.appendChild(card);
    });
    
    dom.feedContent.appendChild(groupDiv);
}

// -------------------------------------------------------------
// COMPOSER & TWEET LOGIC
// -------------------------------------------------------------
function selectReleaseItem(item, dateStr, link) {
    // Clear existing selection classes in DOM
    const allCards = dom.feedContent.querySelectorAll('.update-card');
    allCards.forEach(c => c.classList.remove('selected'));
    
    // Set selected item in state
    state.selectedItem = { item, dateStr, link };
    
    // Add selected class to current card
    const selectedCard = document.getElementById(`card_${item.id}`);
    if (selectedCard) {
        selectedCard.classList.add('selected');
    }
    
    // Show composer and hide placeholder
    dom.composerPlaceholder.style.display = 'none';
    dom.composerBody.style.display = 'flex';
    
    // Set meta
    dom.metaBadge.textContent = item.type;
    dom.metaBadge.className = `meta-badge ${item.type.toLowerCase()}`;
    dom.metaDate.textContent = dateStr;
    
    // Set mock link preview domain/title
    dom.mockLinkTitle.textContent = `BigQuery Release Notes (${dateStr}) - Google Cloud`;
    
    // Generate initial tweet content
    regenerateDefaultTweet();
    
    // Scroll composer into view on mobile
    if (window.innerWidth <= 1024) {
        dom.composerBody.scrollIntoView({ behavior: 'smooth' });
    }
}

function regenerateDefaultTweet() {
    if (!state.selectedItem) return;
    
    const { item, dateStr, link } = state.selectedItem;
    
    // Generate a clean text description
    let bodyText = item.body_text;
    
    // Let's truncate the body dynamically to fit the tweet safely (280 characters)
    // Core details template: "[Type] BigQuery update ([Date]): [Body] [Link] [Tags]"
    const prefix = `📢 BigQuery: [${item.type}] `;
    const linkSection = state.includeLink ? `\n\nNotes: ${link}` : '';
    const tagsSection = state.includeHashtags ? '\n\n#BigQuery #GoogleCloud' : '';
    
    // Calculate remaining character count for the description body
    const baseLength = prefix.length + linkSection.length + tagsSection.length;
    const maxBodyLength = 280 - baseLength - 5; // offset for safety & ellipsis
    
    if (bodyText.length > maxBodyLength) {
        bodyText = bodyText.substring(0, maxBodyLength).trim() + '...';
    }
    
    const tweetContent = `${prefix}${bodyText}${linkSection}${tagsSection}`;
    
    // Set in UI
    dom.tweetText.value = tweetContent;
    updateMockPreview();
    updateCharCount();
}

function updateMockPreview() {
    let text = dom.tweetText.value;
    
    if (!text.trim()) {
        dom.mockTweetText.innerHTML = '<span style="color: var(--text-muted)">Type your tweet content above...</span>';
        return;
    }
    
    // Parse text and format X hashtags, handles, and URLs in blue
    // Escape HTML first to prevent code execution
    let escaped = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
        
    // Highlight Hashtags
    escaped = escaped.replace(/(#[a-zA-Z0-9_]+)/g, '<span class="hashtag">$1</span>');
    // Highlight Mentions
    escaped = escaped.replace(/(@[a-zA-Z0-9_]+)/g, '<span class="mention">$1</span>');
    // Highlight links
    escaped = escaped.replace(/(https?:\/\/[^\s]+)/g, '<span class="link-text">$1</span>');
    
    dom.mockTweetText.innerHTML = escaped;
}

function updateCharCount() {
    const text = dom.tweetText.value;
    const len = text.length;
    const remaining = 280 - len;
    
    dom.charCount.textContent = remaining;
    
    // Style adjustments based on length limits
    if (remaining < 0) {
        dom.charCount.className = 'char-count error';
        dom.tweetBtn.disabled = true;
        setRingColor('#ef4444');
    } else if (remaining <= 20) {
        dom.charCount.className = 'char-count warning';
        dom.tweetBtn.disabled = false;
        setRingColor('#f59e0b');
    } else {
        dom.charCount.className = 'char-count';
        dom.tweetBtn.disabled = len === 0;
        setRingColor('#6366f1');
    }
    
    dom.copyBtn.disabled = len === 0;
    
    // Update SVG Circular Ring
    const percentage = Math.min(len / 280, 1);
    const strokeOffset = RING_CIRCUMFERENCE - (percentage * RING_CIRCUMFERENCE);
    dom.progressRing.style.strokeDashoffset = strokeOffset;
}

function setRingColor(color) {
    dom.progressRing.style.stroke = color;
}

// -------------------------------------------------------------
// UTILITIES & DECORATION
// -------------------------------------------------------------
function getTagColor(type) {
    switch (type.toLowerCase()) {
        case 'feature': return '#10b981';      // Emerald Green
        case 'announcement': return '#818cf8'; // Lavender Indigo
        case 'issue': return '#f43f5e';        // Coral Red
        case 'deprecated': return '#9ca3af';   // Muted Gray
        default: return '#3b82f6';             // Blue
    }
}

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let iconClass = 'fa-solid fa-circle-info';
    if (type === 'success') iconClass = 'fa-solid fa-circle-check';
    if (type === 'error') iconClass = 'fa-solid fa-circle-exclamation';
    
    toast.innerHTML = `
        <i class="${iconClass}"></i>
        <span>${message}</span>
    `;
    
    dom.toastContainer.appendChild(toast);
    
    // Auto remove toast
    setTimeout(() => {
        toast.classList.add('fade-out');
        toast.addEventListener('animationend', () => {
            toast.remove();
        });
    }, 4000);
}
