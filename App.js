import './global.css';
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  ActivityIndicator,
  Alert,
  AppState,
  Vibration,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import {
  clearCredentials,
  getActiveProjectId,
  saveActiveProjectId,
  loadWireGuardSettings,
  saveWireGuardEnabled,
  saveWireGuardTunnelName,
  DEFAULT_WIREGUARD_TUNNEL,
  DEFAULT_APP_LOCK_SETTINGS,
  loadAppLockSettings,
  saveAppLockSettings,
  DEFAULT_TASK_ALERT_SETTINGS,
  loadTaskAlertSettings,
  saveTaskAlertSettings,
  DEFAULT_POLLING_SETTINGS,
  loadPollingSettings,
  savePollingSettings,
  loadPinnedTemplates,
  togglePinnedTemplate,
  loadServerProfiles,
  upsertServerProfile,
  setActiveServerProfile,
  deleteServerProfile,
  deriveHostLabel,
} from './src/services/storage';
import {
  testConnection,
  fetchProjects,
  fetchLastTasks,
  fetchTemplates,
  fetchViews,
  fetchSchedules,
  setScheduleActive,
  updateSchedule,
  fetchInventories,
  fetchEnvironments,
  fetchRepositories,
  fetchProjectEvents,
  runTask,
} from './src/services/semaphoreApi';
import {
  isNativeWireGuardAvailable,
  getWireGuardStatus,
  toggleWireGuardTunnel,
  openWireGuardApp,
  openOwnAppSettings,
} from './src/services/wireguard';
import { shouldLockOnResume } from './src/services/appLock';
import { sendTaskCompletionNotification } from './src/services/taskNotifier';
import {
  normalizeTaskStatus,
  hasActiveTasks,
  countTasksByFilter,
  getLatestTaskByTemplate,
  detectFinishedTasks,
  resolveTemplateName,
} from './src/utils/taskHelpers';

import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { I18nProvider, useI18n } from './src/i18n/I18nContext';

import Header from './src/components/Header';
import BottomTabBar from './src/components/BottomTabBar';
import ProjectSwitcherModal from './src/components/ProjectSwitcherModal';
import ServerSwitcherModal from './src/components/ServerSwitcherModal';
import RunTemplateModal from './src/components/RunTemplateModal';
import TemplateHistoryModal from './src/components/TemplateHistoryModal';
import TaskAlertBanner from './src/components/TaskAlertBanner';
import AppLockOverlay from './src/components/AppLockOverlay';

import OnboardingScreen from './src/screens/OnboardingScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import TemplatesScreen from './src/screens/TemplatesScreen';
import OpsScreen from './src/screens/OpsScreen';
import TaskLogScreen from './src/screens/TaskLogScreen';
import SettingsScreen from './src/screens/SettingsScreen';

export default function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <SafeAreaProvider>
          <AppContent />
        </SafeAreaProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}

function AppContent() {
  const { colors } = useTheme();
  const { t } = useI18n();

  const [isInitializing, setIsInitializing] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [onboardingMode, setOnboardingMode] = useState(null); // null | 'edit' | 'add'
  const [activeTab, setActiveTab] = useState('tasks');

  // Multi-server profiles
  const [serverProfiles, setServerProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState('');
  const [showServerSwitcher, setShowServerSwitcher] = useState(false);

  const [serverUrl, setServerUrl] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [serverVersion, setServerVersion] = useState('');
  const [isOffline, setIsOffline] = useState(false);

  const [projects, setProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState('');
  const [showProjectSwitcher, setShowProjectSwitcher] = useState(false);

  const [tasks, setTasks] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksRefreshing, setTasksRefreshing] = useState(false);
  const [tasksError, setTasksError] = useState(null);

  const [templates, setTemplates] = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [templatesRefreshing, setTemplatesRefreshing] = useState(false);
  const [templatesError, setTemplatesError] = useState(null);

  const [views, setViews] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [inventories, setInventories] = useState([]);
  const [environments, setEnvironments] = useState([]);
  const [repositories, setRepositories] = useState([]);
  const [events, setEvents] = useState([]);
  const [pinnedTemplateIds, setPinnedTemplateIds] = useState([]);
  const [opsLoading, setOpsLoading] = useState(false);

  const [selectedTask, setSelectedTask] = useState(null);
  const [historyTemplate, setHistoryTemplate] = useState(null);
  const [runModalTemplate, setRunModalTemplate] = useState(null);
  const [runModalOverrides, setRunModalOverrides] = useState(null);
  const [isStartingTask, setIsStartingTask] = useState(false);
  const [runModalError, setRunModalError] = useState(null);

  // App Lock & Task Alerts
  const [appLockSettings, setAppLockSettings] = useState(DEFAULT_APP_LOCK_SETTINGS);
  const [isAppLocked, setIsAppLocked] = useState(false);
  const [taskAlertSettings, setTaskAlertSettings] = useState(DEFAULT_TASK_ALERT_SETTINGS);
  const [taskAlertBanner, setTaskAlertBanner] = useState(null);
  const [pollingSettings, setPollingSettings] = useState(DEFAULT_POLLING_SETTINGS);

  // WireGuard VPN toggle state
  const [wireGuardEnabled, setWireGuardEnabled] = useState(false);
  const [wireGuardTunnelName, setWireGuardTunnelName] = useState(
    DEFAULT_WIREGUARD_TUNNEL
  );
  const [vpnActive, setVpnActive] = useState(false);
  const [vpnToggling, setVpnToggling] = useState(false);
  const vpnAvailable = isNativeWireGuardAvailable();

  const credsRef = useRef({ serverUrl: '', apiToken: '' });
  const appStateRef = useRef(AppState.currentState);
  const backgroundedAtRef = useRef(0);
  const appLockRef = useRef(appLockSettings);
  const taskAlertRef = useRef(taskAlertSettings);
  const prevTasksRef = useRef([]);
  const templatesByIdRef = useRef({});
  const refreshInFlightRef = useRef(false);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    credsRef.current = { serverUrl, apiToken };
  }, [serverUrl, apiToken]);

  useEffect(() => {
    appLockRef.current = appLockSettings;
  }, [appLockSettings]);

  useEffect(() => {
    taskAlertRef.current = taskAlertSettings;
  }, [taskAlertSettings]);

  const activeProfile = useMemo(() => {
    if (!serverProfiles.length) return null;
    return (
      serverProfiles.find((p) => String(p.id) === String(activeProfileId)) ||
      serverProfiles[0]
    );
  }, [serverProfiles, activeProfileId]);

  const activeProject = useMemo(() => {
    if (!projects.length) return null;
    return (
      projects.find((p) => String(p.id) === String(activeProjectId)) ||
      projects[0]
    );
  }, [projects, activeProjectId]);

  const templatesById = useMemo(() => {
    const map = {};
    for (const tpl of templates) {
      if (tpl && tpl.id !== undefined) {
        map[String(tpl.id)] = tpl;
      }
    }
    return map;
  }, [templates]);

  useEffect(() => {
    templatesByIdRef.current = templatesById;
  }, [templatesById]);

  const latestTaskByTemplate = useMemo(
    () => getLatestTaskByTemplate(tasks),
    [tasks]
  );

  const activeTasksExist = useMemo(() => hasActiveTasks(tasks), [tasks]);
  const runningCount = useMemo(() => countTasksByFilter(tasks).running, [tasks]);
  const serverLabel = useMemo(
    () => activeProfile?.label || deriveHostLabel(serverUrl, 'semaphore'),
    [activeProfile?.label, serverUrl]
  );

  const showCompletionToast = useCallback((task) => {
    const prefs = taskAlertRef.current;
    if (!prefs?.enabled || !task) return;

    const templateName = resolveTemplateName(task, templatesByIdRef.current);
    setTaskAlertBanner({
      task,
      taskId: task.id,
      status: task.status,
      templateName,
    });
    if (prefs.vibrate) {
      try {
        Vibration.vibrate(140);
      } catch (_err) {
        // ignore if unsupported
      }
    }
    if (prefs.systemNotification) {
      const status = normalizeTaskStatus(task.status);
      const isError = status === 'error' || status === 'rejected';
      const title =
        status === 'success'
          ? t('toast.taskSuccess')
          : isError
          ? t('toast.taskFailed')
          : t('toast.taskStopped');
      sendTaskCompletionNotification({
        taskId: task.id,
        title,
        body: `${templateName} (#${task.id})`,
        isError,
      });
    }
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setTaskAlertBanner(null);
    }, 7000);
  }, [t]);

  const refreshVpnStatus = useCallback(async () => {
    const status = await getWireGuardStatus();
    setVpnActive(Boolean(status.vpnActive));
    return status;
  }, []);

  const loadProjectData = useCallback(
    async (projectId, { manual = false, quiet = false } = {}) => {
      const { serverUrl: url, apiToken: token } = credsRef.current;
      if (!url || !token || !projectId) return;
      if (quiet && refreshInFlightRef.current) return;

      refreshInFlightRef.current = true;
      if (manual) {
        setTasksRefreshing(true);
        setTemplatesRefreshing(true);
      } else if (!quiet) {
        setTasksLoading(true);
        setTemplatesLoading(true);
        setOpsLoading(true);
      }

      try {
        const corePromises = [
          fetchLastTasks({ serverUrl: url, apiToken: token, projectId }),
          fetchTemplates({ serverUrl: url, apiToken: token, projectId }),
        ];

        const extraPromises = quiet
          ? []
          : [
              fetchViews({ serverUrl: url, apiToken: token, projectId }),
              fetchSchedules({ serverUrl: url, apiToken: token, projectId }),
              fetchInventories({ serverUrl: url, apiToken: token, projectId }),
              fetchEnvironments({ serverUrl: url, apiToken: token, projectId }),
              fetchRepositories({ serverUrl: url, apiToken: token, projectId }),
              fetchProjectEvents({ serverUrl: url, apiToken: token, projectId }),
            ];

        const results = await Promise.allSettled([...corePromises, ...extraPromises]);
        const [tasksRes, tplsRes] = results;

        if (tasksRes.status === 'fulfilled') {
          const nextTasks = tasksRes.value;
          const finished = detectFinishedTasks(prevTasksRef.current, nextTasks);
          prevTasksRef.current = nextTasks;
          setTasks(nextTasks);
          setTasksError(null);
          setIsOffline(false);

          if (finished.length > 0) {
            showCompletionToast(finished[0]);
          }
        } else {
          setTasksError(tasksRes.reason?.message || 'Network error');
          if (
            tasksRes.reason?.code === 'NETWORK' ||
            tasksRes.reason?.code === 'TIMEOUT'
          ) {
            setIsOffline(true);
          }
        }

        if (tplsRes.status === 'fulfilled') {
          setTemplates(tplsRes.value);
          setTemplatesError(null);
          setIsOffline(false);
        } else {
          setTemplatesError(tplsRes.reason?.message || 'Network error');
        }

        if (!quiet) {
          const [, , viewsRes, schedRes, invRes, envRes, repoRes, evRes] = results;
          if (viewsRes?.status === 'fulfilled') setViews(viewsRes.value);
          if (schedRes?.status === 'fulfilled') setSchedules(schedRes.value);
          if (invRes?.status === 'fulfilled') setInventories(invRes.value);
          if (envRes?.status === 'fulfilled') setEnvironments(envRes.value);
          if (repoRes?.status === 'fulfilled') setRepositories(repoRes.value);
          if (evRes?.status === 'fulfilled') setEvents(evRes.value);
        }
      } finally {
        refreshInFlightRef.current = false;
        setTasksLoading(false);
        setTasksRefreshing(false);
        setTemplatesLoading(false);
        setTemplatesRefreshing(false);
        setOpsLoading(false);
      }
    },
    [showCompletionToast]
  );

  const refreshProjectsAndData = useCallback(
    async ({ manual = true } = {}) => {
      const { serverUrl: url, apiToken: token } = credsRef.current;
      if (!url || !token) return;
      if (manual) {
        setTasksRefreshing(true);
        setTemplatesRefreshing(true);
      }
      try {
        const list = await fetchProjects({ serverUrl: url, apiToken: token });
        setProjects(list);
        setIsOffline(false);
        let nextProjectId = activeProjectId;
        if (!list.some((p) => String(p.id) === String(nextProjectId))) {
          nextProjectId = list.length > 0 ? String(list[0].id) : '';
          setActiveProjectId(nextProjectId);
          await saveActiveProjectId(nextProjectId);
        }
        if (nextProjectId) {
          await loadProjectData(nextProjectId, { manual });
        }
      } catch (err) {
        if (err?.code === 'NETWORK' || err?.code === 'TIMEOUT') {
          setIsOffline(true);
        }
        setTasksError(err?.message || 'Network error');
        setTasksRefreshing(false);
        setTemplatesRefreshing(false);
      }
    },
    [activeProjectId, loadProjectData]
  );

  // 1. Initial App Boot
  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [
          profileData,
          storedProjectId,
          wgPrefs,
          lockPrefs,
          alertPrefs,
          pollPrefs,
          initialVpn,
        ] = await Promise.all([
          loadServerProfiles(),
          getActiveProjectId(),
          loadWireGuardSettings(),
          loadAppLockSettings(),
          loadTaskAlertSettings(),
          loadPollingSettings(),
          getWireGuardStatus(),
        ]);

        if (!active) return;

        setWireGuardEnabled(wgPrefs.enabled);
        setWireGuardTunnelName(wgPrefs.tunnelName);
        setAppLockSettings(lockPrefs);
        appLockRef.current = lockPrefs;
        setTaskAlertSettings(alertPrefs);
        taskAlertRef.current = alertPrefs;
        setPollingSettings(pollPrefs);
        setVpnActive(Boolean(initialVpn.vpnActive));
        setServerProfiles(profileData.profiles);
        setActiveProfileId(profileData.activeProfileId);

        const activeProf =
          profileData.profiles.find((p) => p.id === profileData.activeProfileId) ||
          profileData.profiles[0] ||
          null;

        if (!activeProf) {
          setIsAuthenticated(false);
          return;
        }

        if (lockPrefs.enabled) {
          setIsAppLocked(true);
        }

        setServerUrl(activeProf.serverUrl);
        setApiToken(activeProf.apiToken);
        credsRef.current = {
          serverUrl: activeProf.serverUrl,
          apiToken: activeProf.apiToken,
        };

        const conn = await testConnection({
          serverUrl: activeProf.serverUrl,
          apiToken: activeProf.apiToken,
        });

        if (!active) return;

        if (conn.ok) {
          setProjects(conn.projects);
          setServerVersion(conn.serverVersion || '');
          setIsOffline(false);
          const resolvedProjectId = conn.projects.some(
            (p) => String(p.id) === String(storedProjectId)
          )
            ? String(storedProjectId)
            : conn.projects.length > 0
            ? String(conn.projects[0].id)
            : '';
          setActiveProjectId(resolvedProjectId);
          await saveActiveProjectId(resolvedProjectId);
          setIsAuthenticated(true);
        } else if (conn.code === 'UNAUTHORIZED') {
          setIsAuthenticated(false);
        } else {
          // Homelab-first: stay signed in offline so user can toggle WireGuard VPN in Header
          setIsOffline(true);
          setActiveProjectId(storedProjectId || '');
          setTasksError(conn.error || null);
          setIsAuthenticated(true);
        }
      } finally {
        if (active) setIsInitializing(false);
      }
    }
    init();
    return () => {
      active = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // 2. Fetch project data & pinned templates whenever authenticated project changes
  const pinProjectKey = activeProject?.id
    ? `${activeProfileId || 'default'}:${activeProject.id}`
    : '';

  useEffect(() => {
    if (!isAuthenticated || !activeProject?.id) return;
    loadProjectData(activeProject.id, { manual: false });
    loadPinnedTemplates(pinProjectKey).then((ids) => setPinnedTemplateIds(ids));
  }, [isAuthenticated, activeProject?.id, pinProjectKey, loadProjectData]);

  // 3. Auto-refresh dashboard while any task is active (and log viewer is closed)
  useEffect(() => {
    if (
      !isAuthenticated ||
      onboardingMode !== null ||
      selectedTask ||
      activeTab !== 'tasks' ||
      !activeProject?.id ||
      !activeTasksExist
    ) {
      return undefined;
    }

    const intervalMs = Math.max(2000, Number(pollingSettings?.dashboardSeconds || 3) * 1000);
    const timer = setInterval(() => {
      loadProjectData(activeProject.id, { quiet: true });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [
    isAuthenticated,
    onboardingMode,
    selectedTask,
    activeTab,
    activeProject?.id,
    activeTasksExist,
    pollingSettings?.dashboardSeconds,
    loadProjectData,
  ]);

  // 4. Refresh VPN state, enforce AppLock timeout & poll tasks on foreground resume
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;

      if (nextState === 'background' && prev === 'active') {
        backgroundedAtRef.current = Date.now();
      }

      if (
        (prev === 'background' || prev === 'inactive') &&
        nextState === 'active'
      ) {
        const lockPrefs = appLockRef.current;
        if (
          isAuthenticated &&
          shouldLockOnResume({
            enabled: lockPrefs?.enabled,
            timeoutSeconds: lockPrefs?.timeoutSeconds,
            backgroundedAt: backgroundedAtRef.current,
          })
        ) {
          setIsAppLocked(true);
        }
        backgroundedAtRef.current = 0;

        refreshVpnStatus();
        if (isAuthenticated && activeProject?.id && !selectedTask) {
          loadProjectData(activeProject.id, { quiet: true });
        }
      }
    });
    return () => sub.remove();
  }, [isAuthenticated, activeProject?.id, selectedTask, refreshVpnStatus, loadProjectData]);

  const handleToggleVpn = useCallback(
    async (tunnelOverride) => {
      if (vpnToggling) return;
      const targetTunnel =
        typeof tunnelOverride === 'string' ? tunnelOverride : wireGuardTunnelName;
      const targetUp = !vpnActive;
      setVpnToggling(true);

      try {
        const result = await toggleWireGuardTunnel({
          tunnelName: targetTunnel,
          targetUp,
        });

        if (!result?.ok) {
          switch (result?.reason) {
            case 'EXPO_GO_UNSUPPORTED':
              Alert.alert(t('wgAlert.expoGoTitle'), t('wgAlert.expoGoBody'));
              break;
            case 'MISSING_TUNNEL_NAME':
              Alert.alert(
                t('wgAlert.missingTunnelTitle'),
                t('wgAlert.missingTunnelBody'),
                [
                  { text: t('common.cancel'), style: 'cancel' },
                  {
                    text: t('common.settings'),
                    onPress: () => {
                      if (isAuthenticated) {
                        setSelectedTask(null);
                        setActiveTab('settings');
                      }
                    },
                  },
                ]
              );
              break;
            case 'WIREGUARD_NOT_INSTALLED':
              Alert.alert(
                t('wgAlert.notInstalledTitle'),
                t('wgAlert.notInstalledBody')
              );
              break;
            case 'PERMISSION_REQUIRED':
              Alert.alert(
                t('wgAlert.permissionTitle'),
                t('wgAlert.permissionBody'),
                [
                  {
                    text: t('settings.wgOpenApp'),
                    onPress: () => openWireGuardApp(),
                  },
                  {
                    text: t('wgAlert.appInfo'),
                    onPress: () => openOwnAppSettings(),
                  },
                  { text: t('common.ok'), style: 'cancel' },
                ]
              );
              break;
            default:
              Alert.alert(
                t('wgAlert.errorTitle'),
                result?.message || t('wgAlert.errorBody')
              );
              break;
          }
          return;
        }

        let latestActive = targetUp;
        for (let attempt = 0; attempt < 6; attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          const status = await getWireGuardStatus();
          latestActive = Boolean(status.vpnActive);
          if (latestActive === targetUp) break;
        }
        setVpnActive(latestActive);

        if (targetUp && latestActive && isAuthenticated) {
          refreshProjectsAndData({ manual: true });
        }
      } finally {
        setVpnToggling(false);
      }
    },
    [vpnToggling, vpnActive, wireGuardTunnelName, isAuthenticated, t, refreshProjectsAndData]
  );

  const handleOpenWireGuardApp = useCallback(async () => {
    const opened = await openWireGuardApp();
    if (!opened) {
      Alert.alert(t('wgAlert.notInstalledTitle'), t('wgAlert.notInstalledBody'));
    }
  }, [t]);

  const handleChangeWireGuardEnabled = useCallback(async (enabled) => {
    setWireGuardEnabled(await saveWireGuardEnabled(enabled));
  }, []);

  const handleChangeWireGuardTunnelName = useCallback(async (name) => {
    setWireGuardTunnelName(await saveWireGuardTunnelName(name));
  }, []);

  const handleChangeAppLockSettings = useCallback(async (partial) => {
    const saved = await saveAppLockSettings(partial);
    setAppLockSettings(saved);
    appLockRef.current = saved;
    if (!saved.enabled) setIsAppLocked(false);
  }, []);

  const handleChangeTaskAlertSettings = useCallback(async (partial) => {
    const saved = await saveTaskAlertSettings(partial);
    setTaskAlertSettings(saved);
    taskAlertRef.current = saved;
  }, []);

  const handleChangePollingSettings = useCallback(async (partial) => {
    const saved = await savePollingSettings(partial);
    setPollingSettings(saved);
  }, []);

  const handleTogglePinTemplate = useCallback(
    async (templateId) => {
      if (!pinProjectKey) return;
      const updated = await togglePinnedTemplate(pinProjectKey, templateId);
      setPinnedTemplateIds(updated);
    },
    [pinProjectKey]
  );

  const applyActiveProfileState = useCallback(
    async (profile, { projectsOverride = null, versionOverride = '' } = {}) => {
      if (!profile) return;
      setActiveProfileId(profile.id);
      setServerUrl(profile.serverUrl);
      setApiToken(profile.apiToken);
      credsRef.current = {
        serverUrl: profile.serverUrl,
        apiToken: profile.apiToken,
      };
      if (profile.wireGuardTunnelName) {
        setWireGuardTunnelName(profile.wireGuardTunnelName);
      }
      prevTasksRef.current = [];
      setTasks([]);
      setTemplates([]);
      setViews([]);
      setSchedules([]);
      setInventories([]);
      setEnvironments([]);
      setRepositories([]);
      setEvents([]);
      setSelectedTask(null);
      setHistoryTemplate(null);
      setRunModalTemplate(null);

      let nextProjects = projectsOverride;
      let nextVersion = versionOverride;
      if (!nextProjects) {
        const conn = await testConnection({
          serverUrl: profile.serverUrl,
          apiToken: profile.apiToken,
        });
        if (conn.ok) {
          nextProjects = conn.projects;
          nextVersion = conn.serverVersion || '';
          setIsOffline(false);
        } else {
          nextProjects = [];
          setIsOffline(true);
          setTasksError(conn.error || null);
        }
      } else {
        setIsOffline(false);
      }

      setServerVersion(nextVersion || '');
      setProjects(nextProjects || []);
      const firstId =
        Array.isArray(nextProjects) && nextProjects.length > 0
          ? String(nextProjects[0].id)
          : '';
      setActiveProjectId(firstId);
      await saveActiveProjectId(firstId);
    },
    []
  );

  const handleConnectSuccess = useCallback(
    async ({
      label,
      serverUrl: nextUrl,
      apiToken: nextToken,
      projects: nextProjects,
      serverVersion: nextVersion,
      wireGuardEnabled: nextWgEnabled,
      wireGuardTunnelName: nextWgTunnel,
    }) => {
      const targetId =
        onboardingMode === 'edit' && activeProfileId
          ? activeProfileId
          : undefined;

      const { profiles: nextProfiles, savedProfile } = await upsertServerProfile({
        id: targetId,
        label,
        serverUrl: nextUrl,
        apiToken: nextToken,
        wireGuardTunnelName:
          typeof nextWgTunnel === 'string' ? nextWgTunnel : wireGuardTunnelName,
      });

      await setActiveServerProfile(savedProfile.id);

      if (typeof nextWgEnabled === 'boolean') {
        setWireGuardEnabled(await saveWireGuardEnabled(nextWgEnabled));
      }
      if (typeof nextWgTunnel === 'string') {
        setWireGuardTunnelName(await saveWireGuardTunnelName(nextWgTunnel));
      }

      setServerProfiles(nextProfiles);
      await applyActiveProfileState(savedProfile, {
        projectsOverride: nextProjects || [],
        versionOverride: nextVersion || '',
      });

      setOnboardingMode(null);
      setIsAuthenticated(true);
      setActiveTab('tasks');
    },
    [onboardingMode, activeProfileId, wireGuardTunnelName, applyActiveProfileState]
  );

  const handleSelectServerProfile = useCallback(
    async (profile) => {
      if (!profile || profile.id === activeProfileId) return;
      const activated = await setActiveServerProfile(profile.id);
      if (activated) {
        await applyActiveProfileState(activated);
        setActiveTab('tasks');
      }
    },
    [activeProfileId, applyActiveProfileState]
  );

  const handleDeleteServerProfile = useCallback(
    async (profileId) => {
      const result = await deleteServerProfile(profileId);
      setServerProfiles(result.profiles);
      if (!result.activeProfile) {
        setServerUrl('');
        setApiToken('');
        credsRef.current = { serverUrl: '', apiToken: '' };
        setProjects([]);
        setActiveProjectId('');
        setTasks([]);
        setTemplates([]);
        setIsAuthenticated(false);
        return;
      }
      if (profileId === activeProfileId) {
        await applyActiveProfileState(result.activeProfile);
      }
    },
    [activeProfileId, applyActiveProfileState]
  );

  const handleDisconnect = useCallback(async () => {
    await clearCredentials();
    setServerProfiles([]);
    setActiveProfileId('');
    setServerUrl('');
    setApiToken('');
    credsRef.current = { serverUrl: '', apiToken: '' };
    setServerVersion('');
    setProjects([]);
    setActiveProjectId('');
    prevTasksRef.current = [];
    setTasks([]);
    setTemplates([]);
    setViews([]);
    setSchedules([]);
    setInventories([]);
    setEnvironments([]);
    setRepositories([]);
    setEvents([]);
    setSelectedTask(null);
    setHistoryTemplate(null);
    setRunModalTemplate(null);
    setRunModalOverrides(null);
    setOnboardingMode(null);
    setIsAuthenticated(false);
  }, []);

  const handleSelectProject = useCallback(async (project) => {
    if (!project) return;
    const nextId = String(project.id);
    setActiveProjectId(nextId);
    await saveActiveProjectId(nextId);
    prevTasksRef.current = [];
    setTasks([]);
    setTemplates([]);
    setViews([]);
    setSchedules([]);
    setInventories([]);
    setEnvironments([]);
    setRepositories([]);
    setEvents([]);
    setTasksError(null);
    setTemplatesError(null);
  }, []);

  const handleOpenRunModal = useCallback((template, overrides = null) => {
    setRunModalError(null);
    setRunModalOverrides(overrides);
    setRunModalTemplate(template);
  }, []);

  const handleRerunTask = useCallback(
    (task) => {
      if (!task) return;
      const tpl =
        templatesById[String(task.template_id)] || {
          id: task.template_id,
          name: resolveTemplateName(task, templatesById),
          playbook: '',
        };
      handleOpenRunModal(tpl, {
        isRerun: true,
        sourceTaskId: task.id,
        limit: task.limit || '',
        message: task.message || `Re-run of #${task.id}`,
        dryRun: Boolean(task.dry_run),
        diff: Boolean(task.diff),
        debug: Boolean(task.debug),
      });
    },
    [templatesById, handleOpenRunModal]
  );

  const handleConfirmRunTemplate = useCallback(
    async ({
      template,
      limit,
      message,
      dryRun,
      diff,
      debug,
      tags,
      skipTags,
      environmentJson,
      buildTaskId,
    }) => {
      if (!activeProject?.id || !template?.id) return;
      setIsStartingTask(true);
      setRunModalError(null);
      try {
        const createdTask = await runTask({
          serverUrl,
          apiToken,
          projectId: activeProject.id,
          templateId: template.id,
          limit,
          message,
          dryRun,
          diff,
          debug,
          tags,
          skipTags,
          environmentJson,
          buildTaskId,
        });

        setRunModalTemplate(null);
        setRunModalOverrides(null);
        loadProjectData(activeProject.id, { quiet: true });

        if (createdTask && createdTask.id !== undefined) {
          setSelectedTask({
            ...createdTask,
            tpl_alias: createdTask.tpl_alias || template.name,
            template_id: createdTask.template_id ?? template.id,
          });
        } else {
          setActiveTab('tasks');
        }
      } catch (err) {
        setRunModalError(err?.message || t('runModal.errorFallback'));
      } finally {
        setIsStartingTask(false);
      }
    },
    [activeProject?.id, serverUrl, apiToken, loadProjectData, t]
  );

  const handleToggleSchedule = useCallback(
    async (schedule, nextActive) => {
      if (!activeProject?.id || !schedule?.id) return;
      const previous = schedules;
      setSchedules((prev) =>
        prev.map((s) =>
          s.id === schedule.id ? { ...s, active: Boolean(nextActive) } : s
        )
      );
      try {
        await setScheduleActive({
          serverUrl,
          apiToken,
          projectId: activeProject.id,
          schedule,
          active: nextActive,
        });
      } catch (err) {
        setSchedules(previous);
        throw err;
      }
    },
    [activeProject?.id, schedules, serverUrl, apiToken]
  );

  const handleUpdateSchedule = useCallback(
    async (schedule, { cronFormat, name, active }) => {
      if (!activeProject?.id || !schedule?.id) return;
      const updated = await updateSchedule({
        serverUrl,
        apiToken,
        projectId: activeProject.id,
        schedule,
        cronFormat,
        name,
        active,
      });
      setSchedules((prev) =>
        prev.map((s) =>
          s.id === schedule.id
            ? {
                ...s,
                ...(updated && typeof updated === 'object' ? updated : {}),
                cron_format: cronFormat,
                name,
                active: Boolean(active),
              }
            : s
        )
      );
    },
    [activeProject?.id, serverUrl, apiToken]
  );

  const handleTaskUpdatedFromLog = useCallback(
    (updatedTask) => {
      if (!updatedTask || updatedTask.id === undefined) return;
      const prevTask = prevTasksRef.current.find(
        (item) => String(item.id) === String(updatedTask.id)
      );
      const finished = prevTask
        ? detectFinishedTasks([prevTask], [updatedTask])
        : [];
      if (finished.length > 0) {
        showCompletionToast(finished[0]);
      }

      const nextList = prevTasksRef.current.map((item) =>
        String(item.id) === String(updatedTask.id)
          ? { ...item, ...updatedTask }
          : item
      );
      prevTasksRef.current = nextList;
      setTasks(nextList);
    },
    [showCompletionToast]
  );

  if (isInitializing) {
    return (
      <View
        style={{ flex: 1, backgroundColor: colors.background }}
        className="items-center justify-center"
      >
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!isAuthenticated || onboardingMode !== null) {
    const isEdit = onboardingMode === 'edit';
    return (
      <SafeAreaView
        edges={['top', 'bottom', 'left', 'right']}
        style={{ flex: 1, backgroundColor: colors.background }}
      >
        <StatusBar style="light" />
        <OnboardingScreen
          initialServerLabel={isEdit ? activeProfile?.label || '' : ''}
          initialServerUrl={isEdit ? serverUrl : ''}
          initialToken={isEdit ? apiToken : ''}
          initialWireGuardEnabled={wireGuardEnabled}
          initialWireGuardTunnelName={isEdit ? wireGuardTunnelName : ''}
          vpnAvailable={vpnAvailable}
          vpnActive={vpnActive}
          vpnToggling={vpnToggling}
          onToggleVpn={handleToggleVpn}
          onConnectSuccess={handleConnectSuccess}
          onCancelEdit={onboardingMode !== null ? () => setOnboardingMode(null) : null}
        />
        {isAppLocked && (
          <AppLockOverlay onUnlock={() => setIsAppLocked(false)} />
        )}
      </SafeAreaView>
    );
  }

  if (selectedTask) {
    return (
      <SafeAreaView
        edges={['top', 'bottom', 'left', 'right']}
        style={{ flex: 1, backgroundColor: colors.sidebar }}
      >
        <StatusBar style="light" />
        <TaskLogScreen
          serverUrl={serverUrl}
          apiToken={apiToken}
          projectId={activeProject?.id}
          initialTask={selectedTask}
          templatesById={templatesById}
          pollIntervalSeconds={pollingSettings?.logSeconds || 1.5}
          onBack={() => {
            setSelectedTask(null);
            if (activeProject?.id) {
              loadProjectData(activeProject.id, { quiet: true });
            }
          }}
          onTaskUpdated={handleTaskUpdatedFromLog}
          onRerunTask={handleRerunTask}
        />
        <RunTemplateModal
          visible={Boolean(runModalTemplate)}
          template={runModalTemplate}
          projectName={activeProject?.name || ''}
          serverUrl={serverUrl}
          apiToken={apiToken}
          projectId={activeProject?.id || ''}
          cachedTasks={tasks}
          inventories={inventories}
          templates={templates}
          initialOverrides={runModalOverrides}
          isSubmitting={isStartingTask}
          error={runModalError}
          onCancel={() => {
            if (!isStartingTask) {
              setRunModalTemplate(null);
              setRunModalOverrides(null);
              setRunModalError(null);
            }
          }}
          onConfirm={handleConfirmRunTemplate}
        />
        {isAppLocked && (
          <AppLockOverlay onUnlock={() => setIsAppLocked(false)} />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <StatusBar style="light" />

      <Header
        activeProject={activeProject}
        projectCount={projects.length}
        onOpenProjectSwitcher={() => setShowProjectSwitcher(true)}
        serverLabel={serverLabel}
        serverVersion={serverVersion}
        serverProfileCount={serverProfiles.length}
        onOpenServerSwitcher={() => setShowServerSwitcher(true)}
        isOffline={isOffline}
        isLoading={tasksRefreshing || templatesRefreshing}
        onRefresh={() => refreshProjectsAndData({ manual: true })}
        showVpnButton={wireGuardEnabled}
        vpnActive={vpnActive}
        vpnToggling={vpnToggling}
        vpnTunnelName={wireGuardTunnelName}
        onToggleVpn={() => handleToggleVpn()}
        onLongPressVpn={handleOpenWireGuardApp}
        runningCount={runningCount}
      />

      <View style={{ flex: 1 }}>
        {activeTab === 'tasks' && (
          <DashboardScreen
            activeProject={activeProject}
            tasks={tasks}
            templatesById={templatesById}
            isLoading={tasksLoading}
            isRefreshing={tasksRefreshing}
            isOffline={isOffline}
            error={tasksError}
            autoRefreshActive={activeTasksExist}
            onRefresh={() => refreshProjectsAndData({ manual: true })}
            onSelectTask={(task) => setSelectedTask(task)}
            onRerunTask={handleRerunTask}
            onOpenProjectSwitcher={() => setShowProjectSwitcher(true)}
          />
        )}

        {activeTab === 'templates' && (
          <TemplatesScreen
            activeProject={activeProject}
            templates={templates}
            views={views}
            pinnedTemplateIds={pinnedTemplateIds}
            latestTaskByTemplate={latestTaskByTemplate}
            isLoading={templatesLoading}
            isRefreshing={templatesRefreshing}
            error={templatesError}
            onRefresh={() => refreshProjectsAndData({ manual: true })}
            onPressRun={(tpl) => handleOpenRunModal(tpl, null)}
            onSelectTemplate={(tpl) => setHistoryTemplate(tpl)}
            onTogglePin={handleTogglePinTemplate}
            onOpenProjectSwitcher={() => setShowProjectSwitcher(true)}
          />
        )}

        {activeTab === 'ops' && (
          <OpsScreen
            serverUrl={serverUrl}
            apiToken={apiToken}
            projectId={activeProject?.id || ''}
            activeProject={activeProject}
            schedules={schedules}
            inventories={inventories}
            environments={environments}
            events={events}
            repositories={repositories}
            tasks={tasks}
            templates={templates}
            templatesById={templatesById}
            isLoading={opsLoading}
            isRefreshing={tasksRefreshing}
            onRefresh={() => refreshProjectsAndData({ manual: true })}
            onToggleSchedule={handleToggleSchedule}
            onUpdateSchedule={handleUpdateSchedule}
            onOpenProjectSwitcher={() => setShowProjectSwitcher(true)}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsScreen
            serverUrl={serverUrl}
            apiToken={apiToken}
            projectCount={projects.length}
            serverProfiles={serverProfiles}
            activeProfileId={activeProfileId}
            onSelectServerProfile={handleSelectServerProfile}
            onAddServerProfile={() => setOnboardingMode('add')}
            onDeleteServerProfile={handleDeleteServerProfile}
            wireGuardEnabled={wireGuardEnabled}
            wireGuardTunnelName={wireGuardTunnelName}
            vpnAvailable={vpnAvailable}
            vpnActive={vpnActive}
            onChangeWireGuardEnabled={handleChangeWireGuardEnabled}
            onChangeWireGuardTunnelName={handleChangeWireGuardTunnelName}
            onOpenWireGuardApp={handleOpenWireGuardApp}
            appLockSettings={appLockSettings}
            onChangeAppLockSettings={handleChangeAppLockSettings}
            taskAlertSettings={taskAlertSettings}
            onChangeTaskAlertSettings={handleChangeTaskAlertSettings}
            pollingSettings={pollingSettings}
            onChangePollingSettings={handleChangePollingSettings}
            onEditServer={() => setOnboardingMode('edit')}
            onDisconnect={handleDisconnect}
          />
        )}
      </View>

      <TaskAlertBanner
        alert={taskAlertBanner}
        onViewLog={(task) => {
          setTaskAlertBanner(null);
          if (task) setSelectedTask(task);
        }}
        onDismiss={() => setTaskAlertBanner(null)}
      />

      <BottomTabBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        runningCount={runningCount}
      />

      <ProjectSwitcherModal
        visible={showProjectSwitcher}
        projects={projects}
        activeProjectId={activeProject?.id || ''}
        onSelectProject={handleSelectProject}
        onClose={() => setShowProjectSwitcher(false)}
      />

      <ServerSwitcherModal
        visible={showServerSwitcher}
        profiles={serverProfiles}
        activeProfileId={activeProfileId}
        onSelectProfile={handleSelectServerProfile}
        onAddServer={() => setOnboardingMode('add')}
        onClose={() => setShowServerSwitcher(false)}
      />

      <TemplateHistoryModal
        visible={Boolean(historyTemplate)}
        template={historyTemplate}
        serverUrl={serverUrl}
        apiToken={apiToken}
        projectId={activeProject?.id || ''}
        cachedTasks={tasks}
        onClose={() => setHistoryTemplate(null)}
        onSelectTask={(task) => setSelectedTask(task)}
        onPressRun={(tpl) => handleOpenRunModal(tpl, null)}
      />

      <RunTemplateModal
        visible={Boolean(runModalTemplate)}
        template={runModalTemplate}
        projectName={activeProject?.name || ''}
        serverUrl={serverUrl}
        apiToken={apiToken}
        projectId={activeProject?.id || ''}
        cachedTasks={tasks}
        inventories={inventories}
        templates={templates}
        initialOverrides={runModalOverrides}
        isSubmitting={isStartingTask}
        error={runModalError}
        onCancel={() => {
          if (!isStartingTask) {
            setRunModalTemplate(null);
            setRunModalOverrides(null);
            setRunModalError(null);
          }
        }}
        onConfirm={handleConfirmRunTemplate}
      />

      {isAppLocked && (
        <AppLockOverlay onUnlock={() => setIsAppLocked(false)} />
      )}
    </SafeAreaView>
  );
}
