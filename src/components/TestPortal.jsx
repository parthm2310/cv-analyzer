import { useState, useEffect, useRef, useCallback } from 'react';
import { getTest, startTest, submitAnswer as saveAnswer, submitTest, recordProctoringEvent } from '../services/api';
import { toast } from 'react-toastify';

const TestPortal = ({ testId, applicationId, onClose }) => {
  const [test, setTest] = useState(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [violations, setViolations] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isStarted, setIsStarted] = useState(false);
  const [isNetworkOnline, setIsNetworkOnline] = useState(navigator.onLine);
  const [cameraStream, setCameraStream] = useState(null);
  const [micStream, setMicStream] = useState(null);
  const [proctoringActive, setProctoringActive] = useState(false);
  const [suspiciousActivity, setSuspiciousActivity] = useState([]);
  
  const intervalRef = useRef(null);
  const recordingRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const cameraVideoRef = useRef(null);
  const violationCheckIntervalRef = useRef(null);
  
  // Use refs to track current state for event handlers
  const testStatusRef = useRef(null);
  const isStartedRef = useRef(false);
  const testIdRef = useRef(testId);
  const violationsRef = useRef(0);
  const handleSelectStartRef = useRef(null);
  const lastActivityTimeRef = useRef(Date.now());
  const mouseMovementCountRef = useRef(0);
  const keyPressCountRef = useRef(0);

  // Keep refs in sync with state
  useEffect(() => {
    testStatusRef.current = test?.status;
    isStartedRef.current = isStarted;
    testIdRef.current = testId;
    violationsRef.current = violations;
  }, [test?.status, isStarted, testId, violations]);

  useEffect(() => {
    loadTest();
    return () => {
      cleanup();
    };
  }, [testId]);

  const cleanup = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (violationCheckIntervalRef.current) clearInterval(violationCheckIntervalRef.current);
    stopRecording();
    stopCameraAndMic();
    disableProctoring();
  };

  // Network monitoring
  useEffect(() => {
    const handleOnline = () => {
      setIsNetworkOnline(true);
      if (isStarted && test?.status === 'in_progress') {
        toast.success('Network connection restored');
      }
    };
    const handleOffline = () => {
      setIsNetworkOnline(false);
      if (isStarted && test?.status === 'in_progress') {
        recordViolation('other', 'Network connection lost');
        toast.error('⚠️ Network connection lost! Please reconnect immediately.');
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isStarted, test?.status]);

  // Enhanced event handlers
  const handleFullscreenChange = useCallback(() => {
    const isFull = !!(document.fullscreenElement || document.webkitFullscreenElement || 
                     document.mozFullScreenElement || document.msFullscreenElement);
    setIsFullscreen(isFull);
    
    // Don't record violations if test is submitted
    if (!isFull && isStartedRef.current && testStatusRef.current === 'in_progress' && !submitting) {
      recordViolation('fullscreen_exit', 'User exited fullscreen mode');
      toast.error('❌ Fullscreen mode is required! Returning to fullscreen...');
      setTimeout(() => requestFullscreen(), 1000);
    }
  }, [submitting]);

  const handleVisibilityChange = useCallback(() => {
    if (document.hidden && isStartedRef.current && testStatusRef.current === 'in_progress' && !submitting) {
      recordViolation('tab_switch', 'User switched tabs or minimized window');
      toast.error('⚠️ Tab switching detected! This is a violation.');
      // Try to bring focus back
      window.focus();
    }
  }, [submitting]);

  const handleWindowBlur = useCallback(() => {
    if (isStartedRef.current && testStatusRef.current === 'in_progress' && !submitting) {
      recordViolation('window_blur', 'Window lost focus');
      toast.error('⚠️ Window focus lost! Please return focus to the test window.');
    }
  }, [submitting]);

  const handleRightClick = useCallback((e) => {
    if (isStartedRef.current && testStatusRef.current === 'in_progress' && !submitting) {
      e.preventDefault();
      e.stopPropagation();
      recordViolation('right_click', 'Right-click detected');
      toast.error('❌ Right-click is disabled during the test.');
      return false;
    }
  }, [submitting]);

  const handleCopyPaste = useCallback((e) => {
    if (isStartedRef.current && testStatusRef.current === 'in_progress' && !submitting) {
      e.preventDefault();
      e.stopPropagation();
      recordViolation('copy_paste', `${e.type} detected`);
      toast.error(`❌ ${e.type === 'copy' ? 'Copy' : e.type === 'paste' ? 'Paste' : 'Cut'} is disabled during the test.`);
      return false;
    }
  }, [submitting]);

  const handleKeyDown = useCallback((e) => {
    if (isStartedRef.current && testStatusRef.current === 'in_progress' && !submitting) {
      // Block developer tools and inspection shortcuts
      const blockedKeys = [
        'F12', 'F11',
        (e.ctrlKey && e.shiftKey && ['I', 'J', 'C', 'K'].includes(e.key)),
        (e.ctrlKey && ['U', 'u', 'S', 's'].includes(e.key)),
        (e.ctrlKey && e.shiftKey && e.key === 'Delete'),
        (e.altKey && e.key === 'Tab'),
        (e.metaKey && e.shiftKey && e.key === 'I')
      ].some(Boolean);

      if (blockedKeys) {
        e.preventDefault();
        e.stopPropagation();
        recordViolation('other', `Blocked shortcut: ${e.key}`);
        toast.error('❌ Developer tools are disabled during the test.');
        return false;
      }

      // Track activity for suspicious behavior detection
      keyPressCountRef.current += 1;
      lastActivityTimeRef.current = Date.now();
    }
  }, [submitting]);

  const handleMouseMove = useCallback(() => {
    if (isStartedRef.current && testStatusRef.current === 'in_progress' && !submitting) {
      mouseMovementCountRef.current += 1;
      lastActivityTimeRef.current = Date.now();
    }
  }, [submitting]);

  // Suspicious activity detection
  useEffect(() => {
    if (!isStarted || test?.status !== 'in_progress' || submitting) return;

    violationCheckIntervalRef.current = setInterval(() => {
      // Don't check for violations if test is being submitted
      if (submitting) {
        return;
      }

      const timeSinceLastActivity = Date.now() - lastActivityTimeRef.current;
      
      // Detect if user is inactive for too long (possible cheating)
      if (timeSinceLastActivity > 60000) { // 1 minute of no activity
        const activity = {
          type: 'inactivity',
          message: 'No activity detected for 1 minute',
          timestamp: new Date()
        };
        setSuspiciousActivity(prev => [...prev, activity]);
        recordViolation('other', 'Extended inactivity detected');
      }

      // Detect unusual mouse/keyboard patterns
      if (mouseMovementCountRef.current > 1000 || keyPressCountRef.current > 500) {
        const activity = {
          type: 'excessive_activity',
          message: 'Unusual activity pattern detected',
          timestamp: new Date()
        };
        setSuspiciousActivity(prev => [...prev, activity]);
      }

      // Reset counters every 30 seconds
      if (Date.now() % 30000 < 1000) {
        mouseMovementCountRef.current = 0;
        keyPressCountRef.current = 0;
      }
    }, 5000);

    return () => {
      if (violationCheckIntervalRef.current) {
        clearInterval(violationCheckIntervalRef.current);
      }
    };
  }, [isStarted, test?.status, submitting]);

  const disableProctoring = useCallback(() => {
    console.log('🔓 Disabling proctoring...');
    
    stopRecording();
    stopCameraAndMic();
    setProctoringActive(false);

    // Remove all event listeners
    document.removeEventListener('fullscreenchange', handleFullscreenChange, true);
    document.removeEventListener('webkitfullscreenchange', handleFullscreenChange, true);
    document.removeEventListener('mozfullscreenchange', handleFullscreenChange, true);
    document.removeEventListener('msfullscreenchange', handleFullscreenChange, true);
    document.removeEventListener('visibilitychange', handleVisibilityChange, true);
    if (window._preventTabSwitch) {
      window.removeEventListener('beforeunload', window._preventTabSwitch);
      delete window._preventTabSwitch;
    }
    window.removeEventListener('blur', handleWindowBlur, true);
    window.removeEventListener('focus', handleWindowFocus, true);
    document.removeEventListener('contextmenu', handleRightClick, true);
    document.removeEventListener('copy', handleCopyPaste, true);
    document.removeEventListener('paste', handleCopyPaste, true);
    document.removeEventListener('cut', handleCopyPaste, true);
    document.removeEventListener('keydown', handleKeyDown, true);
    document.removeEventListener('mousemove', handleMouseMove, true);
    if (handleSelectStartRef.current) {
      document.removeEventListener('selectstart', handleSelectStartRef.current, true);
    }

    if (document.fullscreenElement && testStatusRef.current !== 'in_progress') {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen().catch(() => {});
      else if (document.mozCancelFullScreen) document.mozCancelFullScreen().catch(() => {});
      else if (document.msExitFullscreen) document.msExitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }

    console.log('✅ Proctoring disabled');
  }, [handleFullscreenChange, handleVisibilityChange, handleWindowBlur, handleRightClick, handleCopyPaste, handleKeyDown, handleMouseMove]);

  const handleWindowFocus = useCallback(() => {
    // Window regained focus
  }, []);

  useEffect(() => {
    // Disable proctoring immediately if test is completed, failed, or timeout
    if (test?.status === 'completed' || test?.status === 'failed' || test?.status === 'timeout') {
      console.log('🔓 Test ended, disabling proctoring...', test?.status);
      disableProctoring();
      setProctoringActive(false);
      return;
    }

    // Only enable proctoring if test is actively in progress
    if (isStarted && test?.startedAt && test?.status === 'in_progress' && !submitting) {
      // Ensure timer is running
      if (!intervalRef.current) {
        startTimer();
      }
      setTimeout(() => {
        setupProctoring();
      }, 100);
      
      return () => {
        if (intervalRef.current) clearInterval(intervalRef.current);
        if (violationCheckIntervalRef.current) clearInterval(violationCheckIntervalRef.current);
        disableProctoring();
      };
    } else {
      // Disable proctoring if test is not in progress or if submitting
      if (isStarted || submitting) {
        disableProctoring();
        setProctoringActive(false);
      }
    }
  }, [isStarted, test?.startedAt, test?.status, submitting, disableProctoring]);

  const loadTest = async () => {
    try {
      const result = await getTest(testId);
      setTest(result.test);
      setTimeRemaining(result.test.remainingMinutes * 60 || result.test.timeLimit * 60);
      setViolations(result.test.proctoringData?.violations || 0);
      
      if (result.test.answers) {
        const answerMap = {};
        result.test.answers.forEach(a => {
          answerMap[a.questionIndex] = a.selectedAnswer;
        });
        setAnswers(answerMap);
      }

      if (result.test.status === 'in_progress') {
        setIsStarted(true);
      } else if (result.test.status === 'completed' || result.test.status === 'failed' || result.test.status === 'timeout') {
        disableProctoring();
      }

      setLoading(false);
    } catch (error) {
      console.error('Error loading test:', error);
      toast.error('Failed to load test');
      setLoading(false);
    }
  };

  const handleStartTest = async () => {
    try {
      // Request camera and microphone access first
      await requestCameraAndMic();
      
      // Request fullscreen BEFORE starting test
      await requestFullscreen();
      
      const result = await startTest(testId);
      setTest(result.test);
      setIsStarted(true);
      const initialTime = result.test.remainingMinutes * 60 || result.test.timeLimit * 60;
      setTimeRemaining(initialTime);
      
      // Start timer immediately
      startTimer();
      
      toast.success('Test started! Good luck!');
    } catch (error) {
      console.error('Error starting test:', error);
      toast.error(error.response?.data?.error || 'Failed to start test');
    }
  };

  const requestFullscreen = async () => {
    try {
      const element = document.documentElement;
      if (element.requestFullscreen) {
        await element.requestFullscreen();
      } else if (element.webkitRequestFullscreen) {
        await element.webkitRequestFullscreen();
      } else if (element.mozRequestFullScreen) {
        await element.mozRequestFullScreen();
      } else if (element.msRequestFullscreen) {
        await element.msRequestFullscreen();
      }
      setIsFullscreen(true);
      
      // Prevent exiting fullscreen
      document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement && isStartedRef.current && testStatusRef.current === 'in_progress') {
          requestFullscreen();
        }
      }, { once: true });
    } catch (error) {
      console.error('Fullscreen error:', error);
      toast.error('Fullscreen mode is required to start the test. Please enable it and try again.');
      throw error;
    }
  };

  const requestCameraAndMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user'
        },
        audio: true
      });

      setCameraStream(stream);
      setMicStream(stream);
      
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream;
      }

      // Monitor if user stops camera/mic
      stream.getVideoTracks().forEach(track => {
        track.addEventListener('ended', () => {
          recordViolation('other', 'Camera access stopped');
          toast.error('❌ Camera access is required! Please re-enable it.');
        });
      });

      stream.getAudioTracks().forEach(track => {
        track.addEventListener('ended', () => {
          recordViolation('other', 'Microphone access stopped');
          toast.error('❌ Microphone access is required! Please re-enable it.');
        });
      });

    } catch (error) {
      console.error('Camera/Mic access error:', error);
      toast.error('Camera and microphone access is required for proctoring. Please allow permissions.');
      throw error;
    }
  };

  const stopCameraAndMic = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
      setMicStream(null);
    }
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
  };

  const startTimer = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    
    intervalRef.current = setInterval(() => {
      setTimeRemaining(prev => {
        if (prev <= 1) {
          handleTimeout();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleTimeout = async () => {
    clearInterval(intervalRef.current);
    disableProctoring();
    toast.error('⏰ Time limit exceeded!');
    await handleSubmitTest();
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const setupProctoring = () => {
    // Don't enable proctoring if test is completed, submitting, or not in progress
    if (testStatusRef.current !== 'in_progress' || !isStartedRef.current || submitting) {
      console.log('⚠️ Cannot enable proctoring - test not in progress or submitting', {
        status: testStatusRef.current,
        started: isStartedRef.current,
        submitting
      });
      return;
    }

    console.log('🔒 Enabling enhanced proctoring...');
    
    disableProctoring();
    setProctoringActive(true);

    // Start screen recording
    startRecording().catch(err => {
      console.warn('Screen recording not available:', err);
    });

    // Add all event listeners
    document.addEventListener('fullscreenchange', handleFullscreenChange, true);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange, true);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange, true);
    document.addEventListener('msfullscreenchange', handleFullscreenChange, true);
    document.addEventListener('visibilitychange', handleVisibilityChange, true);

    // Prevent tab switching by blocking beforeunload
    const preventTabSwitch = (e) => {
      if (isStartedRef.current && testStatusRef.current === 'in_progress' && !submitting) {
        e.preventDefault();
        e.returnValue = 'You are not allowed to switch tabs during the test.';
        recordViolation('tab_switch', 'Attempted to switch tabs');
        toast.error('⚠️ Tab switching is not allowed during the test!');
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', preventTabSwitch);
    window._preventTabSwitch = preventTabSwitch;

    window.addEventListener('blur', handleWindowBlur, true);
    window.addEventListener('focus', handleWindowFocus, true);
    document.addEventListener('contextmenu', handleRightClick, true);
    document.addEventListener('copy', handleCopyPaste, true);
    document.addEventListener('paste', handleCopyPaste, true);
    document.addEventListener('cut', handleCopyPaste, true);
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('mousemove', handleMouseMove, true);

    handleSelectStartRef.current = (e) => {
      if (isStartedRef.current && testStatusRef.current === 'in_progress') {
        e.preventDefault();
        return false;
      }
    };
    document.addEventListener('selectstart', handleSelectStartRef.current, true);

    console.log('✅ Enhanced proctoring enabled');
  };

  const recordViolation = async (type, details) => {
    // Don't record violations if test is submitted or not in progress
    if (submitting || testStatusRef.current !== 'in_progress' || !isStartedRef.current) {
      return;
    }

    const currentViolations = violationsRef.current;
    const newViolations = currentViolations + 1;
    setViolations(newViolations);
    violationsRef.current = newViolations;

    try {
      await recordProctoringEvent(testIdRef.current, type, details);
      
      const maxViolations = test?.proctoringData?.maxViolations || 3;
      if (newViolations >= maxViolations) {
        toast.error(`❌ Test terminated due to ${newViolations} violations. Maximum allowed: ${maxViolations}`);
        disableProctoring();
        setProctoringActive(false);
        await handleSubmitTest();
      }
    } catch (error) {
      console.error('Error recording violation:', error);
      toast.warning(`⚠️ Violation detected: ${type}`);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { mediaSource: 'screen' },
        audio: false
      });

      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      recordingRef.current = stream;

      const chunks = [];
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        console.log('Recording stopped, blob size:', blob.size);
        // TODO: Upload to server
      };

      mediaRecorder.start();
      
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        recordViolation('other', 'Screen sharing stopped');
        stopRecording();
      });
    } catch (error) {
      console.error('Screen recording not available:', error);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (recordingRef.current) {
      recordingRef.current.getTracks().forEach(track => track.stop());
      recordingRef.current = null;
    }
  };

  const handleAnswerChange = async (questionIndex, selectedAnswer) => {
    setAnswers(prev => ({
      ...prev,
      [questionIndex]: selectedAnswer
    }));

    try {
      await saveAnswer(testId, questionIndex, selectedAnswer);
    } catch (error) {
      console.error('Error saving answer:', error);
    }
  };

  const handleNext = () => {
    if (currentQuestionIndex < test.questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    }
  };

  const handlePrevious = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(currentQuestionIndex - 1);
    }
  };

  const handleSubmitTest = async () => {
    if (submitting) return;

    const confirmed = window.confirm(
      'Are you sure you want to submit the test? This action cannot be undone.'
    );

    if (!confirmed) return;

    setSubmitting(true);
    
    // Disable proctoring IMMEDIATELY when user confirms submission
    disableProctoring();
    clearInterval(intervalRef.current);
    if (violationCheckIntervalRef.current) {
      clearInterval(violationCheckIntervalRef.current);
    }
    setProctoringActive(false);
    
    try {
      for (const [qIndex, answer] of Object.entries(answers)) {
        await saveAnswer(testId, parseInt(qIndex), answer);
      }

      const result = await submitTest(testId);
      toast.success(`✅ Test submitted! Score: ${result.score}%`);
      
      // Update test status to completed to ensure proctoring stays off
      setTest(prev => prev ? { ...prev, status: 'completed' } : null);
      setIsStarted(false);
      
      // Ensure proctoring is completely disabled
      disableProctoring();
      
      setTimeout(() => {
        onClose();
      }, 2000);
    } catch (error) {
      console.error('Error submitting test:', error);
      toast.error(error.response?.data?.error || 'Failed to submit test');
      setSubmitting(false);
      // Even on error, keep proctoring disabled since test submission was attempted
      disableProctoring();
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-4 border-blue-600 border-t-transparent mx-auto mb-4"></div>
          <p className="text-gray-700 text-lg font-medium">Loading test...</p>
        </div>
      </div>
    );
  }

  if (!test) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-red-600 text-xl mb-4">Test not found</p>
          <button onClick={onClose} className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
            Close
          </button>
        </div>
      </div>
    );
  }

  if (!isStarted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-3xl w-full">
          <div className="text-center mb-6">
            <h2 className="text-4xl font-bold text-gray-900 mb-2">Assessment Test</h2>
            <p className="text-gray-600">Please read all instructions carefully before starting</p>
          </div>
          
          <div className="space-y-4 mb-8">
            <div className="bg-red-50 border-l-4 border-red-500 p-5 rounded-lg">
              <h3 className="font-bold text-red-800 mb-3 text-lg flex items-center gap-2">
                <span>🔒</span> Proctoring & Security Rules
              </h3>
              <ul className="list-disc list-inside space-y-2 text-red-700">
                <li>This test is fully proctored with camera, microphone, and screen recording</li>
                <li>Fullscreen mode is mandatory and will be enforced</li>
                <li>Tab switching, copy/paste, right-click, and developer tools are disabled</li>
                <li>Network connectivity is monitored</li>
                <li>Maximum {test.proctoringData?.maxViolations || 3} violations allowed</li>
                <li>Any suspicious activity will be flagged and recorded</li>
              </ul>
            </div>

            <div className="bg-yellow-50 border-l-4 border-yellow-500 p-5 rounded-lg">
              <h3 className="font-bold text-yellow-800 mb-3 text-lg flex items-center gap-2">
                <span>⚠️</span> Important Guidelines
              </h3>
              <ul className="list-disc list-inside space-y-2 text-yellow-700">
                <li>You have {test.timeLimit} minutes to complete the test</li>
                <li>Ensure stable internet connection throughout the test</li>
                <li>Keep your camera and microphone enabled</li>
                <li>Do not switch tabs or applications</li>
                <li>Answers are auto-saved as you progress</li>
              </ul>
            </div>

            <div className="bg-blue-50 border-l-4 border-blue-500 p-5 rounded-lg">
              <h3 className="font-bold text-blue-800 mb-3 text-lg flex items-center gap-2">
                <span>📋</span> Test Details
              </h3>
              <ul className="list-disc list-inside space-y-2 text-blue-700">
                <li>Total Questions: <strong>{test.questions.length}</strong></li>
                <li>Time Limit: <strong>{test.timeLimit} minutes</strong></li>
                <li>Question Type: <strong>Multiple Choice</strong></li>
                <li>Navigation: <strong>You can navigate between questions</strong></li>
                <li>Review: <strong>You can review and change answers before submission</strong></li>
              </ul>
            </div>
          </div>

          <div className="flex gap-4">
            <button
              onClick={onClose}
              className="flex-1 px-6 py-3 border-2 border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleStartTest}
              className="flex-1 px-6 py-3 bg-gradient-to-r from-green-600 to-green-700 text-white rounded-lg hover:from-green-700 hover:to-green-800 font-semibold shadow-lg transition-all transform hover:scale-105"
            >
              Start Test
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentQuestion = test.questions[currentQuestionIndex];
  const answeredCount = Object.keys(answers).length;
  const progress = ((currentQuestionIndex + 1) / test.questions.length) * 100;
  const timePercentage = (timeRemaining / (test.timeLimit * 60)) * 100;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Enhanced Header Bar */}
      <div className="bg-white border-b-2 border-gray-200 sticky top-0 z-50 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-6">
              <h2 className="text-2xl font-bold text-gray-900">Assessment Test</h2>
              <div className="flex items-center gap-4">
                <div className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm font-semibold">
                  Q{currentQuestionIndex + 1}/{test.questions.length}
                </div>
                {proctoringActive && (
                  <div className="flex items-center gap-2 px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-semibold">
                    <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
                    Proctoring Active
                  </div>
                )}
              </div>
            </div>
            
            <div className="flex items-center gap-6">
              {/* Network Status */}
              <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-sm font-semibold ${
                isNetworkOnline ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
              }`}>
                <span className={`w-2 h-2 rounded-full ${isNetworkOnline ? 'bg-green-500' : 'bg-red-500'}`}></span>
                {isNetworkOnline ? 'Online' : 'Offline'}
              </div>

              {/* Time Remaining */}
              <div className="text-right">
                <div className="text-xs text-gray-500 mb-1">Time Remaining</div>
                <div className={`text-2xl font-bold ${timeRemaining < 300 ? 'text-red-600 animate-pulse' : 'text-gray-900'}`}>
                  {formatTime(timeRemaining)}
                </div>
              </div>
              
              {/* Violations */}
              {violations > 0 && (
                <div className="text-right">
                  <div className="text-xs text-gray-500 mb-1">Violations</div>
                  <div className={`text-2xl font-bold ${violations >= (test.proctoringData?.maxViolations || 3) ? 'text-red-600' : 'text-yellow-600'}`}>
                    {violations}/{test.proctoringData?.maxViolations || 3}
                  </div>
                </div>
              )}

              {!isFullscreen && (
                <div className="bg-red-100 text-red-800 px-4 py-2 rounded-lg text-sm font-bold animate-pulse">
                  ⚠️ Fullscreen Required
                </div>
              )}
            </div>
          </div>

          {/* Progress Bars */}
          <div className="space-y-2">
            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  timePercentage > 50 ? 'bg-green-500' : timePercentage > 25 ? 'bg-yellow-500' : 'bg-red-500'
                }`}
                style={{ width: `${timePercentage}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Camera Preview (Small, Top Right) */}
      {cameraStream && (
        <div className="fixed top-20 right-4 z-40 bg-black rounded-lg shadow-2xl overflow-hidden border-2 border-green-500">
          <video
            ref={cameraVideoRef}
            autoPlay
            muted
            playsInline
            className="w-48 h-36 object-cover"
          />
          <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-70 text-white text-xs px-2 py-1 text-center">
            🔴 Recording
          </div>
        </div>
      )}

      {/* Main Content with Sidebar */}
      <div className="flex max-w-7xl mx-auto px-4 py-8 gap-6">
        {/* Left Sidebar - Question Navigation */}
        <div className="w-64 flex-shrink-0">
          <div className="bg-white rounded-xl shadow-lg p-6 sticky top-24">
            <div className="text-lg font-bold text-gray-900 mb-4">Question Navigation</div>
            <div className="grid grid-cols-5 gap-2 mb-4">
              {test.questions.map((_, index) => (
                <button
                  key={index}
                  onClick={() => setCurrentQuestionIndex(index)}
                  className={`h-12 rounded-lg text-sm font-semibold transition-all transform hover:scale-110 ${
                    index === currentQuestionIndex
                      ? 'bg-blue-600 text-white shadow-lg scale-110'
                      : answers[index] !== undefined
                      ? 'bg-green-100 text-green-700 border-2 border-green-400'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {index + 1}
                </button>
              ))}
            </div>
            <div className="space-y-2 text-xs text-gray-600 pt-4 border-t border-gray-200">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 bg-blue-600 rounded"></div>
                <span>Current</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 bg-green-100 border-2 border-green-400 rounded"></div>
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 bg-gray-100 rounded"></div>
                <span>Unanswered</span>
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-gray-200">
              <div className="text-sm text-gray-600 mb-1">Progress</div>
              <div className="text-2xl font-bold text-blue-600">{answeredCount}/{test.questions.length}</div>
            </div>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1">
          <div className="bg-white rounded-xl shadow-xl p-8 mb-6">
            {/* Question Header */}
            <div className="mb-6 pb-4 border-b-2 border-gray-200">
              <h3 className="text-2xl font-bold text-gray-900 leading-relaxed">
                {currentQuestion.question}
              </h3>
            </div>

            {/* Options */}
            <div className="space-y-3">
              {currentQuestion.options.map((option, index) => (
                <label
                  key={index}
                  className={`flex items-start p-5 border-2 rounded-xl cursor-pointer transition-all duration-200 ${
                    answers[currentQuestionIndex] === index
                      ? 'border-blue-500 bg-blue-50 shadow-md scale-[1.02]'
                      : 'border-gray-200 hover:border-blue-300 hover:bg-blue-50'
                  }`}
                >
                  <input
                    type="radio"
                    name={`question-${currentQuestionIndex}`}
                    value={index}
                    checked={answers[currentQuestionIndex] === index}
                    onChange={() => handleAnswerChange(currentQuestionIndex, index)}
                    className="mt-1 mr-4 w-5 h-5 text-blue-600 focus:ring-2 focus:ring-blue-500"
                  />
                  <span className="flex-1 text-gray-800 text-lg leading-relaxed">{option}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Navigation Buttons */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <div className="flex items-center justify-between">
              <div className="flex gap-3">
                <button
                  onClick={handlePrevious}
                  disabled={currentQuestionIndex === 0}
                  className="px-6 py-3 border-2 border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed font-semibold transition-colors"
                >
                  ← Previous
                </button>
                <button
                  onClick={handleNext}
                  disabled={currentQuestionIndex === test.questions.length - 1}
                  className="px-6 py-3 border-2 border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed font-semibold transition-colors"
                >
                  Next →
                </button>
              </div>

              <button
                onClick={handleSubmitTest}
                disabled={submitting}
                className="px-8 py-3 bg-gradient-to-r from-green-600 to-green-700 text-white rounded-lg hover:from-green-700 hover:to-green-800 disabled:bg-gray-400 disabled:cursor-not-allowed font-bold shadow-lg transition-all transform hover:scale-105"
              >
                {submitting ? 'Submitting...' : 'Submit Test'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TestPortal;
