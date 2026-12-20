(function() {
    const THEME_KEY = 'theme-preference';
    const DEFAULT_LIGHT_KEY = 'default-light';
    const DEFAULT_DARK_KEY = 'default-dark';
    const AUTO = 'auto';

    const VALID_PREFERENCES = [AUTO, 'light', 'dark', 'solarized-light', 'solarized-dark'];
    const VALID_LIGHT_DEFAULTS = ['light', 'solarized-light'];
    const VALID_DARK_DEFAULTS = ['dark', 'solarized-dark'];

    const SUN_ICON = '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>';
    const MOON_ICON = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';

    function safeGetItem(key) {
        try {
            return localStorage.getItem(key);
        } catch (e) {
            return null;
        }
    }

    function safeSetItem(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch (e) {
            // Ignore storage errors (e.g. private browsing / restricted storage)
        }
    }

    function getPreference() {
        const saved = safeGetItem(THEME_KEY);
        return VALID_PREFERENCES.indexOf(saved) !== -1 ? saved : AUTO;
    }

    function getDefaultLight() {
        const saved = safeGetItem(DEFAULT_LIGHT_KEY);
        return VALID_LIGHT_DEFAULTS.indexOf(saved) !== -1 ? saved : 'light';
    }

    function getDefaultDark() {
        const saved = safeGetItem(DEFAULT_DARK_KEY);
        return VALID_DARK_DEFAULTS.indexOf(saved) !== -1 ? saved : 'dark';
    }

    const colorSchemeQuery = typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    function systemPrefersDark() {
        return colorSchemeQuery ? colorSchemeQuery.matches : false;
    }

    function resolveTheme(preference) {
        if (preference === AUTO) {
            return systemPrefersDark() ? getDefaultDark() : getDefaultLight();
        }
        return preference;
    }

    function isDarkTheme(themeId) {
        return themeId === 'dark' || themeId === 'solarized-dark';
    }

    function updateIcons(themeId) {
        const iconHtml = isDarkTheme(themeId) ? MOON_ICON : SUN_ICON;
        document.querySelectorAll('.theme-toggle .theme-icon').forEach(function(icon) {
            icon.innerHTML = iconHtml;
        });
    }

    function updateActiveState(preference) {
        document.querySelectorAll('.theme-option').forEach(function(opt) {
            const isActive = opt.dataset.theme === preference;
            opt.classList.toggle('active', isActive);
            opt.setAttribute('aria-pressed', String(isActive));
        });

        document.querySelectorAll('.theme-defaults').forEach(function(section) {
            section.classList.toggle('is-inactive', preference !== AUTO);
        });
    }

    function syncDefaultSelects() {
        const defaultLightSelect = document.getElementById('default-light');
        const defaultDarkSelect = document.getElementById('default-dark');
        if (defaultLightSelect) {
            defaultLightSelect.value = getDefaultLight();
        }
        if (defaultDarkSelect) {
            defaultDarkSelect.value = getDefaultDark();
        }
    }

    function applyTheme(preference, persist) {
        const validPref = VALID_PREFERENCES.indexOf(preference) !== -1 ? preference : AUTO;
        const resolved = resolveTheme(validPref);
        document.documentElement.setAttribute('data-theme', resolved);
        if (persist !== false) {
            safeSetItem(THEME_KEY, validPref);
        }
        updateIcons(resolved);
        updateActiveState(validPref);
    }

    function setDropdownOpen(isOpen) {
        document.querySelectorAll('.theme-dropdown').forEach(function(d) {
            d.classList.toggle('open', isOpen);
        });
        document.querySelectorAll('.theme-toggle').forEach(function(btn) {
            btn.setAttribute('aria-expanded', String(isOpen));
        });
    }

    function toggleDropdown(e) {
        e.stopPropagation();
        const dropdown = document.querySelector('.theme-dropdown');
        if (!dropdown) return;
        setDropdownOpen(!dropdown.classList.contains('open'));
    }

    function closeDropdownMenu() {
        setDropdownOpen(false);
    }

    // Apply immediately in case theme-init.html was not present
    applyTheme(getPreference(), false);

    // React live to OS light/dark changes while in "auto" mode
    if (colorSchemeQuery) {
        const onSystemThemeChange = function() {
            if (getPreference() === AUTO) {
                applyTheme(AUTO, false);
            }
        };
        if (typeof colorSchemeQuery.addEventListener === 'function') {
            colorSchemeQuery.addEventListener('change', onSystemThemeChange);
        } else if (typeof colorSchemeQuery.addListener === 'function') {
            colorSchemeQuery.addListener(onSystemThemeChange);
        }
    }

    // Keep multiple tabs synchronized
    window.addEventListener('storage', function(e) {
        if (e.key === THEME_KEY || e.key === DEFAULT_LIGHT_KEY || e.key === DEFAULT_DARK_KEY) {
            syncDefaultSelects();
            applyTheme(getPreference(), false);
        }
    });

    function init() {
        const pref = getPreference();
        applyTheme(pref, false);
        syncDefaultSelects();

        document.querySelectorAll('.theme-toggle').forEach(function(button) {
            button.addEventListener('click', toggleDropdown);
        });

        document.querySelectorAll('.theme-option').forEach(function(option) {
            option.addEventListener('click', function(e) {
                e.stopPropagation();
                applyTheme(this.dataset.theme);
                closeDropdownMenu();
            });
        });

        const defaultLightSelect = document.getElementById('default-light');
        const defaultDarkSelect = document.getElementById('default-dark');

        if (defaultLightSelect) {
            defaultLightSelect.addEventListener('change', function() {
                if (VALID_LIGHT_DEFAULTS.indexOf(this.value) !== -1) {
                    safeSetItem(DEFAULT_LIGHT_KEY, this.value);
                    if (getPreference() === AUTO) {
                        applyTheme(AUTO, false);
                    }
                }
            });
        }

        if (defaultDarkSelect) {
            defaultDarkSelect.addEventListener('change', function() {
                if (VALID_DARK_DEFAULTS.indexOf(this.value) !== -1) {
                    safeSetItem(DEFAULT_DARK_KEY, this.value);
                    if (getPreference() === AUTO) {
                        applyTheme(AUTO, false);
                    }
                }
            });
        }

        // Close dropdown only when clicking outside the entire switcher wrapper
        document.addEventListener('click', function(e) {
            if (!e.target.closest('.theme-toggle-wrapper')) {
                closeDropdownMenu();
            }
        });

        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape') {
                closeDropdownMenu();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    // Expose for manual theme selection if needed
    window.setTheme = function(themeId) {
        applyTheme(themeId);
    };
})();
