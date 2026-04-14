document.addEventListener('DOMContentLoaded', () => {
  const groupTabsBtn = document.getElementById('groupTabsBtn');
  const closeDupesBtn = document.getElementById('closeDupesBtn');
  const statusMessage = document.getElementById('statusMessage');

  // Helper to extract the root domain, handling common subdomains and ccTLDs reasonably
  function getDomain(url) {
    try {
      const hostname = new URL(url).hostname;
      if (!hostname) return null;
      
      // Basic heuristic to group subdomains together for major sites
      const parts = hostname.split('.');
      if (parts.length > 2) {
         if (parts[parts.length - 2].length <= 3 && parts[parts.length - 1].length <= 3) {
            return parts.slice(-3).join('.');
         }
         return parts.slice(-2).join('.');
      }
      return hostname;
    } catch {
      return null;
    }
  }

  function showStatus(text) {
    statusMessage.textContent = text;
    statusMessage.classList.add('show');
    setTimeout(() => {
      statusMessage.classList.remove('show');
    }, 3000);
  }

  // Pre-defined material colors that chrome.tabGroups supports
  const CHROME_COLORS = [
    'grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'
  ];

  groupTabsBtn.addEventListener('click', async () => {
    try {
      // Query tabs across ALL windows
      const allTabs = await chrome.tabs.query({});
      
      const windowsTabs = {};
      // Group tabs by Window ID first, because Tab Groups are per-window
      allTabs.forEach(tab => {
        if (!windowsTabs[tab.windowId]) {
          windowsTabs[tab.windowId] = [];
        }
        windowsTabs[tab.windowId].push(tab);
      });

      let groupedCount = 0;

      for (const [windowIdStr, tabsInWindow] of Object.entries(windowsTabs)) {
        const windowId = parseInt(windowIdStr, 10);
        
        // Group tabs by domain within this window
        const domainGroups = {};
        for (const tab of tabsInWindow) {
          // ignore tabs that don't have proper URLs
          if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('about:') || tab.url.startsWith('edge://')) {
            continue;
          }
          
          const domain = getDomain(tab.url);
          if (domain) {
            if (!domainGroups[domain]) domainGroups[domain] = [];
            domainGroups[domain].push(tab);
          }
        }

        let colorIndex = 0;

        for (const [domain, tabs] of Object.entries(domainGroups)) {
          if (tabs.length > 0) {
            const tabIds = tabs.map(t => t.id);
            const groupId = await chrome.tabs.group({ tabIds, createProperties: { windowId } });
            
            // Set group title and a color
            await chrome.tabGroups.update(groupId, {
              title: domain,
              color: CHROME_COLORS[colorIndex % CHROME_COLORS.length],
              collapsed: true // Auto collapse directly after grouping to tidy up
            });
            
            groupedCount += tabs.length;
            colorIndex++;
          }
        }
      }

      showStatus(`Organized ${groupedCount} tabs!`);
    } catch (e) {
      console.error(e);
      showStatus('Error: ' + e.message);
    }
  });

  closeDupesBtn.addEventListener('click', async () => {
    try {
      const allTabs = await chrome.tabs.query({});
      const seenUrls = new Set();
      const duplicateIds = [];

      allTabs.forEach(tab => {
        if (tab.url) {
          if (seenUrls.has(tab.url)) {
            duplicateIds.push(tab.id);
          } else {
            seenUrls.add(tab.url);
          }
        }
      });

      if (duplicateIds.length > 0) {
        await chrome.tabs.remove(duplicateIds);
        showStatus(`Closed ${duplicateIds.length} duplicate tab(s).`);
      } else {
        showStatus('No duplicates found.');
      }
    } catch (e) {
      console.error(e);
      showStatus('Error finding duplicates: ' + e.message);
    }
  });
});
