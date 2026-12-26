import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight, ArrowLeft, ArrowRight, Bell, BookOpen, CalendarDays, Check, CheckCircle2,
  ChevronDown, Clock3, GraduationCap, LayoutDashboard, Library, LogOut, Menu, MessageSquare,
  Plus, Search, Send, Settings2, ShieldCheck, Sparkles, Users, X
} from 'lucide-react';
import './styles.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const departments = ['All departments', 'Business', 'Computer Science', 'Economics', 'Environmental Studies', 'Humanities', 'Life Sciences', 'Mathematics', 'Psychology'];
const courseColors = ['violet', 'blue', 'green', 'coral', 'amber', 'rose', 'cyan', 'lime'];

async function request(path, token, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || 'The request could not be completed.');
  return body;
}

function initials(name = '') {
  return name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

function formatDate(value, options = { month: 'short', day: 'numeric' }) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, options);
}

function App() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('campus_token') || '');
  const [page, setPage] = useState('dashboard');
  const [courses, setCourses] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('All departments');
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '', role: 'student' });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [courseForm, setCourseForm] = useState({ title: '', department: 'Computer Science', level: 'Year 1', term: 'Semester 1 · 2027', credits: 12, description: '', color: 'violet', modules: '' });
  const [assignmentForm, setAssignmentForm] = useState({ title: '', instructions: '', due_at: '', points: 30 });
  const [announcementForm, setAnnouncementForm] = useState({ title: '', body: '' });
  const [gradeForms, setGradeForms] = useState({});
  const [answers, setAnswers] = useState({});
  const [pendingEnrollment, setPendingEnrollment] = useState(null);

  const loadCourses = useCallback(async () => {
    const data = await request('/api/courses', token || null);
    setCourses(data);
    return data;
  }, [token]);

  const loadUserData = useCallback(async activeToken => {
    const account = await request('/api/auth/me', activeToken);
    setUser(account);
    const [home, assignmentList, announcementList] = await Promise.all([
      request('/api/dashboard', activeToken),
      request('/api/assignments', activeToken),
      request('/api/announcements', activeToken),
    ]);
    setDashboard(home);
    setAssignments(assignmentList);
    setAnnouncements(announcementList);
    if (account.role === 'instructor') {
      setSubmissions(await request('/api/instructor/submissions', activeToken));
    } else {
      setSubmissions([]);
    }
    return home;
  }, []);

  useEffect(() => {
    loadCourses().catch(err => setError(err.message));
  }, [loadCourses]);

  useEffect(() => {
    if (!token) return;
    loadUserData(token).catch(() => {
      localStorage.removeItem('campus_token');
      setToken('');
      setUser(null);
    });
  }, [token, loadUserData]);

  useEffect(() => {
    const courseId = window.location.pathname.match(/^\/courses\/([^/]+)$/)?.[1];
    if (!courseId) return;
    request(`/api/courses/${encodeURIComponent(courseId)}`, token || null)
      .then(course => {
        setSelectedCourse(course);
        setPage('course');
      })
      .catch(err => {
        setError(err.message);
        window.history.replaceState({}, '', '/');
      });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const courseId = window.location.pathname.match(/^\/courses\/([^/]+)$/)?.[1];
      if (courseId) {
        request(`/api/courses/${encodeURIComponent(courseId)}`, token || null).then(course => {
          setSelectedCourse(course);
          setPage('course');
        }).catch(err => setError(err.message));
      } else {
        setSelectedCourse(null);
        setPage('dashboard');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [token]);

  const refreshData = useCallback(async () => {
    await loadCourses();
    if (token) await loadUserData(token);
    if (selectedCourse) {
      const updated = await request(`/api/courses/${encodeURIComponent(selectedCourse.id)}`, token || null);
      setSelectedCourse(updated);
    }
  }, [loadCourses, loadUserData, selectedCourse, token]);

  const goTo = (nextPage) => {
    setPage(nextPage);
    setMobileOpen(false);
    setError('');
    if (window.location.pathname.startsWith('/courses/')) {
      window.history.pushState({}, '', '/');
    }
    setSelectedCourse(null);
  };

  const openCourse = async (course) => {
    try {
      const details = await request(`/api/courses/${encodeURIComponent(course.id)}`, token || null);
      setSelectedCourse(details);
      setPage('course');
      setMobileOpen(false);
      window.history.pushState({}, '', `/courses/${encodeURIComponent(course.id)}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err.message);
    }
  };

  const authenticate = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const mode = authMode === 'signup' ? 'register' : 'login';
      const payload = authMode === 'signup' ? authForm : { email: authForm.email, password: authForm.password };
      const session = await request(`/api/auth/${mode}`, null, { method: 'POST', body: JSON.stringify(payload) });
      localStorage.setItem('campus_token', session.access_token);
      setToken(session.access_token);
      setUser(session.user);
      setAuthForm(form => ({ ...form, password: '' }));
      await loadUserData(session.access_token);
      await loadCourses(session.access_token);
      if (pendingEnrollment && session.user.role === 'student') {
        await request(`/api/courses/${encodeURIComponent(pendingEnrollment)}/enroll`, session.access_token, { method: 'POST' });
        setPendingEnrollment(null);
        await loadCourses(session.access_token);
        await loadUserData(session.access_token);
        setPage('courses');
        setNotice(`Welcome to Campus, ${session.user.name.split(' ')[0]}. You are enrolled in your course.`);
      } else {
        setPendingEnrollment(null);
        setPage('dashboard');
        setNotice(pendingEnrollment ? 'Instructor accounts cannot enroll in student courses.' : `Welcome to Campus, ${session.user.name.split(' ')[0]}.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    let logoutNotice = 'You have signed out.';
    try {
      if (token) await request('/api/auth/logout', token, { method: 'POST' });
    } catch (err) {
      logoutNotice = `Signed out locally; the server did not confirm logout: ${err.message}`;
    } finally {
      localStorage.removeItem('campus_token');
      setToken('');
      setUser(null);
      setDashboard(null);
      setAssignments([]);
      setSubmissions([]);
      setAnnouncements([]);
      setPage('dashboard');
      setNotice(logoutNotice);
    }
  };

  const enroll = async (course) => {
    if (!user) {
      setPendingEnrollment(course.id);
      setPage('auth');
      setAuthMode('signup');
      setAuthForm(form => ({ ...form, role: 'student' }));
      setNotice('Create a student account to join this course.');
      return;
    }
    try {
      await request(`/api/courses/${encodeURIComponent(course.id)}/enroll`, token, { method: 'POST' });
      await refreshData();
      setNotice(`You are enrolled in ${course.title}.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const createCourse = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await request('/api/courses', token, {
        method: 'POST',
        body: JSON.stringify({ ...courseForm, credits: Number(courseForm.credits), modules: courseForm.modules.split('\n') }),
      });
      await refreshData();
      setCourseForm({ title: '', department: 'Computer Science', level: 'Year 1', term: 'Semester 1 · 2027', credits: 12, description: '', color: 'violet', modules: '' });
      setNotice('Your new course is published.');
      setPage('courses');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const createAssignment = async (event) => {
    event.preventDefault();
    if (!selectedCourse) return;
    try {
      await request(`/api/courses/${encodeURIComponent(selectedCourse.id)}/assignments`, token, {
        method: 'POST',
        body: JSON.stringify({ ...assignmentForm, points: Number(assignmentForm.points) }),
      });
      await refreshData();
      setAssignmentForm({ title: '', instructions: '', due_at: '', points: 30 });
      setNotice('Assignment added to the course.');
    } catch (err) {
      setError(err.message);
    }
  };

  const submitAnswer = async (assignmentId) => {
    try {
      await request(`/api/assignments/${encodeURIComponent(assignmentId)}/submissions`, token, {
        method: 'POST',
        body: JSON.stringify({ answer: answers[assignmentId] || '' }),
      });
      await refreshData();
      setAnswers(current => ({ ...current, [assignmentId]: '' }));
      setNotice('Your work has been submitted.');
    } catch (err) {
      setError(err.message);
    }
  };

  const completeModule = async (course, moduleId) => {
    try {
      await request(`/api/courses/${encodeURIComponent(course.id)}/modules/${encodeURIComponent(moduleId)}/complete`, token, { method: 'POST' });
      await refreshData();
      setNotice('Module marked complete. Keep up the great work.');
    } catch (err) {
      setError(err.message);
    }
  };

  const gradeSubmission = async (submission) => {
    const values = gradeForms[submission.id] || { grade: '', feedback: '' };
    try {
      await request(`/api/submissions/${encodeURIComponent(submission.id)}/grade`, token, {
        method: 'PATCH',
        body: JSON.stringify({ grade: Number(values.grade), feedback: values.feedback || '' }),
      });
      await refreshData();
      setNotice('Submission graded. The student can now see your feedback.');
    } catch (err) {
      setError(err.message);
    }
  };

  const publishAnnouncement = async (event) => {
    event.preventDefault();
    if (!selectedCourse) return;
    try {
      await request(`/api/courses/${encodeURIComponent(selectedCourse.id)}/announcements`, token, {
        method: 'POST',
        body: JSON.stringify(announcementForm),
      });
      await refreshData();
      setAnnouncementForm({ title: '', body: '' });
      setNotice('Announcement shared with the course.');
    } catch (err) {
      setError(err.message);
    }
  };

  const visibleCourses = useMemo(() => courses.filter(course => (
    (department === 'All departments' || course.department === department)
    && `${course.title} ${course.department} ${course.instructor} ${course.description}`.toLowerCase().includes(search.toLowerCase())
  )), [courses, department, search]);

  const navItems = user?.role === 'instructor'
    ? [
      { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
      { id: 'catalog', label: 'Course catalog', icon: Library },
      { id: 'courses', label: 'My teaching', icon: BookOpen },
      { id: 'create-course', label: 'Create a course', icon: Plus },
      { id: 'submissions', label: 'Submissions', icon: CheckCircle2, count: submissions.filter(item => item.grade === null).length },
    ]
    : [
      { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
      { id: 'catalog', label: 'Course catalog', icon: Library },
      { id: 'courses', label: 'My learning', icon: BookOpen },
      { id: 'assignments', label: 'Assignments', icon: CheckCircle2, count: assignments.filter(item => !item.submission).length },
    ];

  const pageTitle = page === 'catalog' ? 'Course catalog'
    : page === 'courses' ? user?.role === 'instructor' ? 'My teaching' : 'My learning'
      : page === 'assignments' ? 'Assignments'
        : page === 'create-course' ? 'Create a course'
          : page === 'submissions' ? 'Student submissions'
            : page === 'course' ? selectedCourse?.title || 'Course overview'
              : 'Overview';

  return (
    <div className="campus-app">
      <aside className={`campus-sidebar ${mobileOpen ? 'open' : ''}`}>
        <button className="campus-brand" onClick={() => goTo('dashboard')}>
          <span className="campus-brand-icon"><GraduationCap size={22} /></span>
          <span>CAMPUS<small>LEARNING PLATFORM</small></span>
        </button>
        <div className="sidebar-campus-label">UNIVERSITY PORTAL</div>
        {user && <div className="sidebar-user-card"><div className="sidebar-avatar">{initials(user.name)}</div><span><b>{user.name}</b><small>{user.role} account</small></span><ChevronDown size={15} /></div>}
        <div className="sidebar-section-title">LEARNING SPACE</div>
        <nav className="campus-nav">
          {navItems.map(item => {
            const Icon = item.icon;
            return <button key={item.id} className={page === item.id || (page === 'course' && item.id === 'courses') ? 'active' : ''} onClick={() => goTo(item.id)}><Icon size={17} /><span>{item.label}</span>{item.count > 0 && <b className="nav-count">{item.count}</b>}</button>;
          })}
        </nav>
        <div className="sidebar-bottom-card"><div className="sidebar-help-icon"><Sparkles size={17} /></div><b>Make this term count</b><p>Small steps every week add up to real progress.</p><button onClick={() => goTo('catalog')}>Explore courses <ArrowRight size={14} /></button></div>
        <div className="sidebar-footer"><span className="online-indicator" /> Learning portal online <small>STUDENT SERVICES · 2027</small></div>
      </aside>
      {mobileOpen && <button className="sidebar-scrim" onClick={() => setMobileOpen(false)} aria-label="Close menu" />}
      <div className="campus-main">
        <header className="campus-header">
          <button className="mobile-sidebar-toggle" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={19} /></button>
          <div className="campus-breadcrumb"><span>Campus</span><span>/</span><b>{pageTitle}</b></div>
          <div className="campus-header-actions"><span className="term-chip"><CalendarDays size={14} /> Semester 1 · 2027</span><button className="icon-action" aria-label="Announcements" onClick={() => user ? goTo(user.role === 'instructor' ? 'courses' : 'dashboard') : setPage('auth')}><Bell size={17} />{announcements.length > 0 && user && <i />}</button>{user ? <button className="header-user" onClick={signOut}><span className="header-avatar">{initials(user.name)}</span><span><b>{user.name}</b><small>Sign out</small></span><LogOut size={15} /></button> : <button className="header-signin" onClick={() => { setPage('auth'); setAuthMode('login'); }}>Sign in <ArrowRight size={15} /></button>}</div>
        </header>

        <main className="campus-content">
          {notice && <div className="campus-notice"><CheckCircle2 size={16} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={15} /></button></div>}
          {error && <div className="campus-error"><ShieldCheck size={16} />{error}<button onClick={() => setError('')} aria-label="Dismiss"><X size={15} /></button></div>}

          {page === 'auth' && (
            <section className="auth-shell">
              <div className="auth-story"><div className="campus-brand-icon"><GraduationCap size={23} /></div><span className="section-kicker">YOUR UNIVERSITY, IN ONE PLACE</span><h1>Learn with purpose.<br /><em>Grow together.</em></h1><p>Courses, coursework and your university community — all in one calm, connected space.</p><div className="auth-story-points"><span><Check size={15} />Your learning journey</span><span><Check size={15} />Your course community</span></div><div className="auth-story-art"><div className="auth-orbit orbit-a" /><div className="auth-orbit orbit-b" /><BookOpen size={58} /></div></div>
              <form className="auth-card" onSubmit={authenticate}><button type="button" className="auth-back" onClick={() => { setPendingEnrollment(null); goTo('dashboard'); }}><ArrowLeft size={15} /> Back to campus</button><span className="section-kicker">{authMode === 'signup' ? 'JOIN THE CAMPUS COMMUNITY' : 'WELCOME BACK'}</span><h2>{authMode === 'signup' ? 'Create your account' : 'Sign in to learn'}</h2><p>{authMode === 'signup' ? 'Get started with a student or instructor account.' : 'Pick up where you left off in your courses.'}</p>{authMode === 'signup' && <label>Full name<input required minLength="2" value={authForm.name} onChange={event => setAuthForm({ ...authForm, name: event.target.value })} placeholder="Your name" /></label>}<label>University email<input required type="email" value={authForm.email} onChange={event => setAuthForm({ ...authForm, email: event.target.value })} placeholder="you@university.edu" /></label><label>Password<input required minLength="8" type="password" value={authForm.password} onChange={event => setAuthForm({ ...authForm, password: event.target.value })} placeholder="At least 8 characters" /></label>{authMode === 'signup' && <label>Account type<select value={authForm.role} onChange={event => setAuthForm({ ...authForm, role: event.target.value })}><option value="student">Student · take courses and submit work</option><option value="instructor">Instructor · teach and review work</option></select></label>}{error && <div className="form-inline-error">{error}</div>}<button className="primary-button auth-submit" disabled={loading}>{loading ? 'Please wait…' : authMode === 'signup' ? 'Create account' : 'Sign in'} <ArrowRight size={16} /></button><div className="auth-switch">{authMode === 'signup' ? 'Already have an account?' : 'New to Campus?'} <button type="button" onClick={() => { setAuthMode(authMode === 'signup' ? 'login' : 'signup'); setError(''); }}>{authMode === 'signup' ? 'Sign in' : 'Create an account'}</button></div><div className="auth-demo-note"><ShieldCheck size={14} />Demo accounts and course activity are stored locally in memory.</div></form>
            </section>
          )}

          {page === 'dashboard' && (!user ? (
            <section className="welcome-dashboard">
              <div className="welcome-hero"><div className="welcome-copy"><span className="section-kicker"><i /> THE CAMPUS LEARNING EXPERIENCE</span><h1>Make space for<br /><em>what's next.</em></h1><p>A thoughtful home for your courses, ideas and academic progress. Explore the catalog and find your next class.</p><div className="welcome-actions"><button className="primary-button" onClick={() => goTo('catalog')}>Explore courses <ArrowRight size={16} /></button><button className="text-button" onClick={() => { setPage('auth'); setAuthMode('signup'); }}>Join your campus <ArrowDownRight size={16} /></button></div><div className="welcome-proof"><span className="mini-avatars"><i>J</i><i>M</i><i>A</i><i>+</i></span><span><b>One campus, many paths</b><small>Find courses taught by your university community</small></span></div></div><div className="welcome-illustration"><div className="welcome-sun" /><div className="welcome-book-card"><div className="book-card-top"><span><BookOpen size={16} /></span><b>YOUR LEARNING SPACE</b><i /></div><div className="book-card-lines"><i /><i /><i /></div><div className="book-card-progress"><div className="progress-ring"><span>72<small>%</small></span></div><span><b>Steady progress</b><small>One lesson at a time</small></span></div><div className="book-card-tags"><span>Curiosity</span><span>Practice</span><span>Growth</span></div></div><div className="floating-lecture"><span><GraduationCap size={16} /></span><b>Learn something new</b></div><div className="floating-note"><Sparkles size={15} /><span>Ideas grow here</span></div><div className="welcome-caption">A GOOD PLACE TO BEGIN <span>01 / 03</span></div></div><div className="welcome-stats"><div><b>{courses.length.toString().padStart(2, '0')}</b><span>courses to explore</span></div><i /><div><b>{new Set(courses.map(course => course.department)).size.toString().padStart(2, '0')}</b><span>study areas</span></div><i /><div><b>01</b><span>campus community</span></div><button onClick={() => goTo('catalog')}>Find your course <ArrowRight size={15} /></button></div></div>
              <CatalogPreview courses={courses.slice(0, 4)} openCourse={openCourse} onAll={() => goTo('catalog')} />
            </section>
          ) : (
            <StudentDashboard user={user} dashboard={dashboard} announcements={announcements} openCourse={openCourse} goTo={goTo} />
          ))}

          {page === 'catalog' && <section className="page-section"><PageHeading kicker="FIND YOUR NEXT CLASS" title="Course catalog" description="Explore courses across the university and discover where your curiosity takes you." /><div className="catalog-toolbar"><label className="course-search"><Search size={17} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search courses, departments, instructors" /></label><label className="department-filter"><Settings2 size={15} /><select value={department} onChange={event => setDepartment(event.target.value)}>{departments.map(item => <option key={item}>{item}</option>)}</select><ChevronDown size={14} /></label></div><div className="catalog-results-label"><span>{visibleCourses.length} {visibleCourses.length === 1 ? 'course' : 'courses'} available</span><span><Sparkles size={14} /> SEMESTER 1 · 2027</span></div><CourseGrid courses={visibleCourses} openCourse={openCourse} user={user} enroll={enroll} /></section>}

          {page === 'courses' && <section className="page-section"><PageHeading kicker={user?.role === 'instructor' ? 'YOUR TEACHING SPACE' : 'YOUR LEARNING SPACE'} title={user?.role === 'instructor' ? 'My teaching' : 'My learning'} description={user?.role === 'instructor' ? 'Manage your course spaces, share updates and support your students.' : 'Pick up where you left off, review your modules and keep your semester moving.'} action={user?.role === 'instructor' && <button className="primary-button" onClick={() => goTo('create-course')}><Plus size={16} /> Create a course</button>} />{dashboard?.courses?.length ? <CourseGrid courses={dashboard.courses} openCourse={openCourse} user={user} enroll={enroll} /> : <EmptyState icon={user?.role === 'instructor' ? Plus : Library} title={user?.role === 'instructor' ? 'Start your first course' : 'Your learning space is ready'} description={user?.role === 'instructor' ? 'Create a course and invite students into your learning community.' : 'Browse the catalog and enroll in courses to see them here.'} action={() => goTo(user?.role === 'instructor' ? 'create-course' : 'catalog')} actionLabel={user?.role === 'instructor' ? 'Create a course' : 'Explore courses'} />}</section>}

          {page === 'assignments' && user?.role === 'student' && <section className="page-section"><PageHeading kicker="STAY ON TRACK" title="Assignments" description="Your coursework and feedback from across your enrolled courses." /><AssignmentList assignments={assignments} answers={answers} setAnswers={setAnswers} submitAnswer={submitAnswer} openCourse={openCourse} /></section>}

          {page === 'create-course' && user?.role === 'instructor' && <section className="page-section create-course-page"><PageHeading kicker="BUILD A LEARNING SPACE" title="Create a course" description="Set up a course space with a clear overview and an ordered module plan." /><form className="lms-form course-create-form" onSubmit={createCourse}><label>Course title<input required minLength="4" value={courseForm.title} onChange={event => setCourseForm({ ...courseForm, title: event.target.value })} placeholder="e.g. Introduction to Environmental Science" /></label><div className="form-two-columns"><label>Department<input required value={courseForm.department} onChange={event => setCourseForm({ ...courseForm, department: event.target.value })} placeholder="Department" /></label><label>Study level<select value={courseForm.level} onChange={event => setCourseForm({ ...courseForm, level: event.target.value })}>{['Year 1', 'Year 2', 'Year 3', 'Postgraduate', 'Open course'].map(item => <option key={item}>{item}</option>)}</select></label></div><div className="form-two-columns"><label>Term<input required value={courseForm.term} onChange={event => setCourseForm({ ...courseForm, term: event.target.value })} /></label><label>Credits<input required type="number" min="1" max="60" value={courseForm.credits} onChange={event => setCourseForm({ ...courseForm, credits: event.target.value })} /></label></div><label>Course overview<textarea required minLength="30" rows="4" value={courseForm.description} onChange={event => setCourseForm({ ...courseForm, description: event.target.value })} placeholder="What will students learn? What should they expect?" /></label><label>Module plan <small>One module title per line</small><textarea required rows="5" value={courseForm.modules} onChange={event => setCourseForm({ ...courseForm, modules: event.target.value })} placeholder={'Course orientation\\nCore concepts\\nApplied project'} /></label><label>Course color<select value={courseForm.color} onChange={event => setCourseForm({ ...courseForm, color: event.target.value })}>{courseColors.map(color => <option key={color} value={color}>{color.charAt(0).toUpperCase() + color.slice(1)}</option>)}</select></label><button className="primary-button" disabled={loading}><Plus size={16} /> {loading ? 'Publishing…' : 'Publish course'}</button></form></section>}

          {page === 'submissions' && user?.role === 'instructor' && <section className="page-section"><PageHeading kicker="REVIEW & RESPOND" title="Student submissions" description="Review submitted work, leave constructive feedback and record grades." />{submissions.length ? <div className="submission-list">{submissions.map(item => <article className="submission-card" key={item.id}><div className="submission-heading"><div className="submission-avatar">{initials(item.student_name)}</div><div><b>{item.student_name}</b><span>{item.assignment_title} · {item.course_title}</span></div><span className={`submission-status ${item.grade === null ? 'awaiting' : 'graded'}`}>{item.grade === null ? 'Needs review' : `${item.grade} points`}</span></div><p className="submission-answer">{item.answer}</p><small className="submission-date">Submitted {new Date(item.submitted_at).toLocaleDateString()}</small>{item.grade === null ? <div className="grade-form"><label>Grade<input type="number" min="0" max="1000" value={gradeForms[item.id]?.grade ?? ''} onChange={event => setGradeForms({ ...gradeForms, [item.id]: { ...gradeForms[item.id], grade: event.target.value } })} placeholder="Points" /></label><label>Feedback<input value={gradeForms[item.id]?.feedback || ''} onChange={event => setGradeForms({ ...gradeForms, [item.id]: { ...gradeForms[item.id], feedback: event.target.value } })} placeholder="A note for your student" /></label><button className="primary-button small-button" onClick={() => gradeSubmission(item)}><Check size={14} /> Save grade</button></div> : <div className="saved-feedback"><b>Feedback shared</b><p>{item.feedback || 'No written feedback added.'}</p></div>}</article>)}</div> : <EmptyState icon={CheckCircle2} title="No submissions to review yet" description="Student work submitted for your courses will appear here." action={() => goTo('courses')} actionLabel="View your courses" />}</section>}

          {page === 'course' && selectedCourse && <CourseDetail key={selectedCourse.id} course={selectedCourse} user={user} assignments={assignments.filter(item => item.course_id === selectedCourse.id)} announcements={announcements.filter(item => item.course_id === selectedCourse.id)} onBack={() => { window.history.pushState({}, '', '/'); goTo(user ? 'courses' : 'catalog'); }} onEnroll={() => enroll(selectedCourse)} onCompleteModule={moduleId => completeModule(selectedCourse, moduleId)} onAssignment={createAssignment} assignmentForm={assignmentForm} setAssignmentForm={setAssignmentForm} announcementForm={announcementForm} setAnnouncementForm={setAnnouncementForm} onAnnouncement={publishAnnouncement} answers={answers} setAnswers={setAnswers} submitAnswer={submitAnswer} />}
        </main>
        <footer className="campus-footer"><span>CAMPUS LEARNING PLATFORM</span><span>Learn together. Go further.</span><span>STUDENT SERVICES · 2027</span></footer>
      </div>
    </div>
  );
}

function PageHeading({ kicker, title, description, action }) {
  return <div className="page-heading"><div><span className="section-kicker">{kicker}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

function CourseGrid({ courses, openCourse, user, enroll }) {
  if (!courses?.length) return <EmptyState icon={Library} title="No courses match those filters" description="Try changing your search or department." />;
  return <div className="course-grid">{courses.map((course, index) => <CourseCard key={course.id} course={course} index={index} openCourse={openCourse} user={user} enroll={enroll} />)}</div>;
}

function CourseCard({ course, index, openCourse, user, enroll }) {
  const color = course.color || courseColors[index % courseColors.length];
  return <article className={`course-card tone-${color}`}><button className="course-card-open" onClick={() => openCourse(course)} aria-label={`View ${course.title}`}><div className="course-card-art"><span className="course-art-kicker">{course.department}</span><span className="course-art-index">{String(index + 1).padStart(2, '0')}</span><div className="course-art-symbol"><BookOpen size={25} /></div><span className="course-art-lines"><i /><i /><i /></span></div></button><div className="course-card-body"><div className="course-card-meta"><span>{course.level}</span><i />{course.credits} credits</div><button className="course-card-title" onClick={() => openCourse(course)}>{course.title}</button><p className="course-card-instructor"><span className="instructor-dot">{initials(course.instructor).slice(0, 1)}</span>{course.instructor}</p><p className="course-card-description">{course.description}</p><div className="course-card-footer"><span><Users size={14} />{course.enrollment_count || 0} learners</span>{user?.role === 'student' && !course.is_enrolled ? <button onClick={() => enroll(course)}>Enroll <ArrowRight size={14} /></button> : <button onClick={() => openCourse(course)}>{course.is_enrolled ? 'Continue' : 'Explore'} <ArrowRight size={14} /></button>}</div></div></article>;
}

function CatalogPreview({ courses, openCourse, onAll }) {
  return <section className="catalog-preview"><div className="preview-heading"><div><span className="section-kicker">A FEW PLACES TO START</span><h2>Ideas worth exploring</h2></div><button className="text-button" onClick={onAll}>Browse all courses <ArrowRight size={15} /></button></div><CourseGrid courses={courses} openCourse={openCourse} /></section>;
}

function StudentDashboard({ user, dashboard, announcements, openCourse, goTo }) {
  const myCourses = dashboard?.courses || [];
  const upcoming = (dashboard?.assignments || []).filter(item => !item.submission).slice(0, 4);
  return <section className="student-dashboard"><div className="dashboard-welcome"><div><span className="section-kicker"><i /> YOUR LEARNING, AT A GLANCE</span><h1>Good day, {user.name.split(' ')[0]} <span>✦</span></h1><p>Every lesson is a step forward. Here’s your campus snapshot.</p></div><div className="welcome-date"><CalendarDays size={15} /> SEMESTER 1 · 2027</div></div><div className="student-stat-grid"><StatCard icon={BookOpen} label="Enrolled courses" value={dashboard?.course_count || 0} note="Your active learning spaces" /><StatCard icon={Clock3} label="To do next" value={dashboard?.pending_count || 0} note="Assignments awaiting you" accent /><StatCard icon={CheckCircle2} label="Graded work" value={dashboard?.completed_count || 0} note="Feedback ready to review" /></div><div className="dashboard-two-column"><section className="dashboard-panel"><div className="panel-heading"><div><span className="section-kicker">PICK UP WHERE YOU LEFT OFF</span><h2>My courses</h2></div><button className="panel-link" onClick={() => goTo('courses')}>All courses <ArrowRight size={14} /></button></div>{myCourses.length ? <div className="dashboard-course-list">{myCourses.slice(0, 3).map((course, index) => <button className="dashboard-course-row" key={course.id} onClick={() => openCourse(course)}><span className={`dashboard-course-icon tone-${course.color}`}><BookOpen size={17} /></span><span className="dashboard-course-info"><b>{course.title}</b><small>{course.department} · {course.instructor}</small><span className="mini-progress"><i style={{ width: `${course.progress || 0}%` }} /></span></span><span className="dashboard-course-progress">{course.progress || index * 13}%<small>progress</small></span><ArrowRight className="row-arrow" size={16} /></button>)}</div> : <div className="compact-empty"><p>Your courses will appear here after you enroll.</p><button className="panel-link" onClick={() => goTo('catalog')}>Browse the catalog <ArrowRight size={14} /></button></div>}</section><section className="dashboard-panel due-panel"><div className="panel-heading"><div><span className="section-kicker">PLAN YOUR WEEK</span><h2>Coming up</h2></div><button className="panel-link" onClick={() => goTo('assignments')}>All tasks <ArrowRight size={14} /></button></div>{upcoming.length ? <div className="upcoming-list">{upcoming.map(item => <div className="upcoming-row" key={item.id}><span className="due-date"><b>{new Date(`${item.due_at}T12:00:00`).getDate()}</b><small>{new Date(`${item.due_at}T12:00:00`).toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</small></span><span className="upcoming-info"><b>{item.title}</b><small>{item.course_title} · {item.points} points</small></span><span className="due-arrow"><ArrowRight size={15} /></span></div>)}</div> : <div className="compact-empty"><p>No upcoming assignments. Enjoy the breathing room.</p><button className="panel-link" onClick={() => goTo('assignments')}>Review assignments <ArrowRight size={14} /></button></div>}</section></div><div className="dashboard-two-column dashboard-bottom"><section className="dashboard-panel announcement-panel"><div className="panel-heading"><div><span className="section-kicker">FROM YOUR CLASSROOMS</span><h2>Course updates</h2></div><MessageSquare size={18} className="panel-heading-icon" /></div>{announcements.length ? announcements.slice(0, 3).map(item => <div className="announcement-row" key={item.id}><span className="announcement-icon"><Bell size={15} /></span><span><b>{item.title}</b><small>{item.instructor} · {formatDate(item.created_at.slice(0, 10))}</small><p>{item.body}</p></span></div>) : <p className="muted-copy">Course updates from your instructors will show here.</p>}</section><section className="dashboard-quote"><span className="quote-mark">“</span><p>The beautiful thing about learning is that nobody can take it away from you.</p><span>— B. B. KING</span><div className="quote-flower">✳</div></section></div></section>;
}

function StatCard({ icon: Icon, label, value, note, accent }) {
  return <article className={`student-stat-card ${accent ? 'accent' : ''}`}><span className="stat-icon"><Icon size={18} /></span><span className="stat-label">{label}</span><b>{value}</b><small>{note}</small></article>;
}

function AssignmentList({ assignments, answers, setAnswers, submitAnswer, openCourse }) {
  if (!assignments.length) return <EmptyState icon={CheckCircle2} title="No assignments yet" description="Enroll in courses to see your coursework here." />;
  return <div className="assignment-list">{assignments.map(item => <article className="assignment-card" key={item.id}><div className="assignment-card-top"><div className="assignment-course-tag">{item.course_title}</div><span className={item.submission ? item.submission.grade === null ? 'assignment-status submitted' : 'assignment-status graded' : 'assignment-status pending'}>{item.submission ? item.submission.grade === null ? 'Submitted' : 'Graded' : 'To do'}</span></div><h2>{item.title}</h2><p>{item.instructions}</p><div className="assignment-meta"><span><CalendarDays size={14} /> Due {formatDate(item.due_at, { weekday: 'short', month: 'short', day: 'numeric' })}</span><span>{item.points} points</span></div>{item.submission ? <div className="submission-result"><b>Your response</b><p>{item.submission.answer}</p>{item.submission.grade !== null && <div className="grade-feedback"><strong>{item.submission.grade} / {item.points}</strong><span>{item.submission.feedback || 'Your instructor has graded this work.'}</span></div>}</div> : <div className="answer-box"><textarea value={answers[item.id] || ''} onChange={event => setAnswers({ ...answers, [item.id]: event.target.value })} placeholder="Write a response to your instructor…" rows="3" /><button className="primary-button small-button" onClick={() => submitAnswer(item.id)}><Send size={14} /> Submit work</button></div>}<button className="assignment-course-link" onClick={() => openCourse({ id: item.course_id })}>Open course <ArrowRight size={14} /></button></article>)}</div>;
}

function CourseDetail({ course, user, assignments, announcements, onBack, onEnroll, onCompleteModule, onAssignment, assignmentForm, setAssignmentForm, announcementForm, setAnnouncementForm, onAnnouncement, answers, setAnswers, submitAnswer }) {
  const canManage = user?.role === 'instructor' && course.instructor_id === user.id;
  const isEnrolled = course.is_enrolled;
  const [activeModuleId, setActiveModuleId] = useState(course.modules[0]?.id || '');
  const activeModule = course.modules.find(module => module.id === activeModuleId);
  return (
    <section className="course-detail-page">
      <button className="detail-back-button" onClick={onBack}><ArrowLeft size={15} /> Back to courses</button>
      <div className={`course-detail-hero tone-${course.color}`}>
        <span className="section-kicker">{course.department} · {course.level}</span>
        <h1>{course.title}</h1>
        <p>{course.description}</p>
        <div className="detail-hero-meta"><span><span className="instructor-dot">{initials(course.instructor).slice(0, 1)}</span>{course.instructor}</span><i />{course.term}<i />{course.credits} credits</div>
        <div className="detail-hero-art"><BookOpen size={58} /></div>
      </div>
      <div className="detail-content-grid">
        <div className="course-detail-main">
          <section className="detail-panel">
            <div className="panel-heading"><div><span className="section-kicker">YOUR COURSE ROADMAP</span><h2>Modules</h2></div><span className="module-count">{course.progress || 0}% COMPLETE</span></div>
            <div className="module-list">{course.modules.map((module, index) => <button className={`module-row ${activeModuleId === module.id ? 'selected' : ''}`} key={module.id} onClick={() => setActiveModuleId(module.id)}><span className={`module-number ${module.complete ? 'complete' : ''}`}>{module.complete ? <Check size={14} /> : String(index + 1).padStart(2, '0')}</span><span><b>{module.title}</b><small>Learning module · {module.duration}</small></span><ArrowRight size={15} /></button>)}</div>
            {activeModule && <article className="module-reader"><span className="section-kicker">MODULE {String(course.modules.findIndex(module => module.id === activeModule.id) + 1).padStart(2, '0')} · {activeModule.duration.toUpperCase()}</span><h3>{activeModule.title}</h3><p>{activeModule.content}</p>{user?.role === 'student' && isEnrolled && <button className="primary-button small-button" disabled={activeModule.complete} onClick={() => onCompleteModule(activeModule.id)}>{activeModule.complete ? <><Check size={14} /> Lesson complete</> : <>Mark lesson complete <Check size={14} /></>}</button>}</article>}
          </section>
          <section className="detail-panel">
            <div className="panel-heading"><div><span className="section-kicker">COURSEWORK</span><h2>Assignments</h2></div><span className="module-count">{assignments.length} TASKS</span></div>
            {assignments.length ? <div className="detail-assignment-list">{assignments.map(item => <article key={item.id}><div><b>{item.title}</b><p>{item.instructions}</p><small>Due {formatDate(item.due_at)} · {item.points} points</small></div>{item.submission ? <span className="assignment-status submitted">{item.submission.grade === null ? 'Submitted' : `${item.submission.grade} points`}</span> : user?.role === 'student' && isEnrolled ? <div className="detail-submit"><textarea rows="2" value={answers[item.id] || ''} onChange={event => setAnswers({ ...answers, [item.id]: event.target.value })} placeholder="Your response" /><button onClick={() => submitAnswer(item.id)} aria-label="Submit assignment"><Send size={15} /></button></div> : <Clock3 size={16} className="detail-muted-icon" />}</article>)}</div> : <p className="muted-copy">No assignments have been published yet.</p>}
          </section>
          <section className="detail-panel">
            <div className="panel-heading"><div><span className="section-kicker">STAY IN THE LOOP</span><h2>Announcements</h2></div><MessageSquare size={17} className="panel-heading-icon" /></div>
            {announcements.length ? announcements.map(item => <article className="detail-announcement" key={item.id}><b>{item.title}</b><small>{item.instructor} · {formatDate(item.created_at.slice(0, 10))}</small><p>{item.body}</p></article>) : <p className="muted-copy">Course updates will appear here.</p>}
          </section>
        </div>
        <aside className="course-detail-aside">
          <section className="detail-panel join-panel"><span className="section-kicker">{canManage ? 'YOUR COURSE SPACE' : isEnrolled ? 'YOU ARE ENROLLED' : 'JOIN THE LEARNING SPACE'}</span><h2>{canManage ? 'Welcome, instructor' : isEnrolled ? 'Ready to continue?' : 'Learn with your community'}</h2><p>{canManage ? 'Share an update or add new coursework for your students.' : isEnrolled ? 'Your modules and assignments are ready when you are.' : 'Enroll to access this course, submit work and get updates from your instructor.'}</p>{!user ? <button className="primary-button full-button" onClick={onEnroll}>Create student account <ArrowRight size={15} /></button> : user.role === 'student' && !isEnrolled ? <button className="primary-button full-button" onClick={onEnroll}>Enroll in course <ArrowRight size={15} /></button> : null}<div className="join-facts"><span><Users size={15} />{course.enrollment_count} learners</span><span><CalendarDays size={15} />{course.term}</span><span><BookOpen size={15} />{course.credits} credits</span></div></section>
          {canManage && <>
            <section className="detail-panel inline-management"><span className="section-kicker">ADD COURSEWORK</span><h3>New assignment</h3><form className="compact-form" onSubmit={onAssignment}><label>Assignment title<input required minLength="4" value={assignmentForm.title} onChange={event => setAssignmentForm({ ...assignmentForm, title: event.target.value })} placeholder="e.g. Reflection journal" /></label><label>Instructions<textarea required minLength="20" rows="3" value={assignmentForm.instructions} onChange={event => setAssignmentForm({ ...assignmentForm, instructions: event.target.value })} placeholder="Explain what students should do…" /></label><div className="form-two-columns"><label>Due date<input required type="date" value={assignmentForm.due_at} onChange={event => setAssignmentForm({ ...assignmentForm, due_at: event.target.value })} /></label><label>Points<input required type="number" min="1" value={assignmentForm.points} onChange={event => setAssignmentForm({ ...assignmentForm, points: event.target.value })} /></label></div><button className="primary-button full-button"><Plus size={14} /> Add assignment</button></form></section>
            <section className="detail-panel inline-management"><span className="section-kicker">COURSE COMMUNITY</span><h3>Share an update</h3><form className="compact-form" onSubmit={onAnnouncement}><label>Announcement title<input required minLength="4" value={announcementForm.title} onChange={event => setAnnouncementForm({ ...announcementForm, title: event.target.value })} placeholder="What should students know?" /></label><label>Message<textarea required minLength="10" rows="3" value={announcementForm.body} onChange={event => setAnnouncementForm({ ...announcementForm, body: event.target.value })} placeholder="Write a short course update…" /></label><button className="primary-button full-button"><Send size={14} /> Publish update</button></form></section>
          </>}
        </aside>
      </div>
    </section>
  );
}

function EmptyState({ icon: Icon, title, description, action, actionLabel }) {
  return <div className="empty-state"><span><Icon size={22} /></span><h2>{title}</h2><p>{description}</p>{action && <button className="primary-button" onClick={action}>{actionLabel || 'Explore courses'} <ArrowRight size={15} /></button>}</div>;
}

export default App;
