import { useState, useEffect, useRef, useCallback } from 'react';
import { getAllJobs, scrapeJobs } from '../services/api';
import { toast } from 'react-toastify';
import JobDetails from './JobDetails';
import { stripHTML } from '../utils/htmlUtils';

const formatDate = (date) => {
  if (!date) return '';
  const now = new Date();
  const postDate = new Date(date);
  const diffTime = Math.abs(now - postDate);
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return '1 day ago';
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  return postDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const BrowseJobs = ({ onJobSelect }) => {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [generatingJobs, setGeneratingJobs] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalJobs, setTotalJobs] = useState(0);
  const [selectedJob, setSelectedJob] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [savedJobs, setSavedJobs] = useState(new Set());
  const [showFilters, setShowFilters] = useState(true);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [sortBy, setSortBy] = useState('relevance');
  const searchInputRef = useRef(null);
  const searchTimeoutRef = useRef(null);

  // Enhanced Filters
  const [filters, setFilters] = useState({
    search: '',
    category: '',
    level: '',
    location: '',
    jobType: '',
    salaryMin: '',
    salaryMax: '',
    datePosted: '', // '24h', 'week', 'month', 'all'
    companySize: '',
    remote: false,
  });

  // Quick filter presets
  const quickFilters = [
    { id: 'remote', label: 'Remote', icon: '🏠' },
    { id: 'fulltime', label: 'Full-time', icon: '💼' },
    { id: 'senior', label: 'Senior', icon: '⭐' },
    { id: 'recent', label: 'Past week', icon: '📅' },
  ];

  const categories = [
    'Frontend Development',
    'Backend Development',
    'Full-Stack Development',
    'Data Science',
    'DevOps',
    'Mobile Development',
    'AI/ML',
    'Cloud Computing',
    'Security',
    'QA/Testing',
  ];

  const levels = ['Junior', 'Mid-Level', 'Senior', 'Lead', 'Principal'];
  const jobTypes = ['Full-time', 'Part-time', 'Contract', 'Internship', 'Remote', 'Hybrid'];
  const datePostedOptions = [
    { value: '24h', label: 'Past 24 hours' },
    { value: 'week', label: 'Past week' },
    { value: 'month', label: 'Past month' },
    { value: 'all', label: 'All time' },
  ];
  const companySizes = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'];

  // Debounced search
  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    
    searchTimeoutRef.current = setTimeout(() => {
      fetchJobs(1);
    }, 500);

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [filters.search]);

  // Fetch jobs when filters change (except search which is debounced)
  useEffect(() => {
    if (filters.search === '') {
    fetchJobs(1);
    }
  }, [
    filters.category,
    filters.level,
    filters.location,
    filters.jobType,
    filters.salaryMin,
    filters.salaryMax,
    filters.datePosted,
    filters.companySize,
    filters.remote,
    sortBy,
  ]);

  const fetchJobs = async (pageNum) => {
    setLoading(true);
    try {
      const result = await getAllJobs(pageNum, 15, filters);
      let jobsData = result.data || [];
      
      // Client-side sorting
      if (sortBy === 'date') {
        jobsData.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      } else if (sortBy === 'salary') {
        jobsData.sort((a, b) => {
          const aSalary = a.salary?.max || a.salary?.min || 0;
          const bSalary = b.salary?.max || b.salary?.min || 0;
          return bSalary - aSalary;
        });
      }
      
      setJobs(jobsData);
      setTotalPages(result.pagination?.pages || 1);
      setTotalJobs(result.pagination?.total || 0);
      setPage(pageNum);
    } catch (error) {
      console.error('Error fetching jobs:', error);
      toast.error('Failed to load jobs');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateJobs = async () => {
    setGeneratingJobs(true);
    try {
      const skills = (filters.search || '')
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const result = await scrapeJobs(skills, true);
      const added = result?.count ?? (result?.data?.length || 0);
      const newCount = result?.newCount ?? 0;
      const updatedCount = result?.updatedCount ?? 0;
      
      if (result?.message) {
        if (added > 0) {
          toast.success(result.message);
        } else {
          toast.info(result.message);
        }
      }
      
      if (added > 0) {
        fetchJobs(1);
      } else if (newCount === 0 && updatedCount === 0) {
        toast.warning('No new jobs were scraped. Try different search terms.');
      }
    } catch (error) {
      console.error('Error scraping jobs:', error);
      const errorMessage = error.response?.data?.error || error.message || 'Failed to scrape jobs. Check backend Python setup.';
      toast.error(errorMessage);
    } finally {
      setGeneratingJobs(false);
    }
  };

  const handleViewDetails = (job) => {
    setSelectedJob(job);
    setShowDetails(true);
  };

  const handleAnalyzeJob = (payload) => {
    if (onJobSelect) {
      onJobSelect(payload);
    }
    setShowDetails(false);
    toast.success('Job description loaded for analysis!');
  };

  const handleFilterChange = (name, value) => {
    setFilters((prev) => ({
      ...prev,
      [name]: value,
    }));
    setPage(1);
  };

  const handleQuickFilter = (filterId) => {
    switch (filterId) {
      case 'remote':
        handleFilterChange('remote', !filters.remote);
        break;
      case 'fulltime':
        handleFilterChange('jobType', filters.jobType === 'Full-time' ? '' : 'Full-time');
        break;
      case 'senior':
        handleFilterChange('level', filters.level === 'Senior' ? '' : 'Senior');
        break;
      case 'recent':
        handleFilterChange('datePosted', filters.datePosted === 'week' ? '' : 'week');
        break;
    }
  };

  const handleClearFilters = () => {
    setFilters({
      search: '',
      category: '',
      level: '',
      location: '',
      jobType: '',
      salaryMin: '',
      salaryMax: '',
      datePosted: '',
      companySize: '',
      remote: false,
    });
    if (searchInputRef.current) {
      searchInputRef.current.value = '';
    }
    setPage(1);
  };

  const removeFilter = (filterName) => {
    if (filterName === 'remote') {
      handleFilterChange('remote', false);
    } else {
      handleFilterChange(filterName, '');
    }
  };

  const toggleSaveJob = (e, jobId) => {
    e.stopPropagation();
    setSavedJobs((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(jobId)) {
        newSet.delete(jobId);
        toast.info('Job unsaved');
      } else {
        newSet.add(jobId);
        toast.success('Job saved');
      }
      return newSet;
    });
  };

  // Get active filters for display
  const getActiveFilters = () => {
    const active = [];
    if (filters.search) active.push({ key: 'search', label: `Search: "${filters.search}"` });
    if (filters.category) active.push({ key: 'category', label: filters.category });
    if (filters.level) active.push({ key: 'level', label: filters.level });
    if (filters.location) active.push({ key: 'location', label: filters.location });
    if (filters.jobType) active.push({ key: 'jobType', label: filters.jobType });
    if (filters.remote) active.push({ key: 'remote', label: 'Remote' });
    if (filters.salaryMin) active.push({ key: 'salaryMin', label: `Salary: $${filters.salaryMin}+` });
    if (filters.salaryMax) active.push({ key: 'salaryMax', label: `Salary: up to $${filters.salaryMax}` });
    if (filters.datePosted && filters.datePosted !== 'all') {
      const dateLabel = datePostedOptions.find(opt => opt.value === filters.datePosted)?.label || filters.datePosted;
      active.push({ key: 'datePosted', label: dateLabel });
    }
    if (filters.companySize) active.push({ key: 'companySize', label: `${filters.companySize} employees` });
    return active;
  };

  const activeFilters = getActiveFilters();
  const activeFiltersCount = activeFilters.length;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Enhanced Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Job Search</h1>
              <p className="text-sm text-gray-500 mt-1">Find your next opportunity</p>
            </div>
        <button
          onClick={handleGenerateJobs}
          disabled={generatingJobs}
              className="hidden md:flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 disabled:from-gray-400 disabled:to-gray-500 disabled:cursor-not-allowed transition-all shadow-md hover:shadow-lg text-sm font-semibold"
        >
          {generatingJobs ? (
            <>
                  <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Scraping...
            </>
          ) : (
            <>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  Scrape Jobs
            </>
          )}
        </button>
      </div>

          {/* Enhanced Search Bar */}
          <div className="relative">
        <input
              ref={searchInputRef}
          type="text"
          name="search"
              placeholder="Search jobs, titles, companies, or keywords..."
          value={filters.search}
              onChange={(e) => handleFilterChange('search', e.target.value)}
              className="w-full px-5 py-4 pl-14 pr-32 border-2 border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-gray-900 placeholder-gray-400 text-base transition-all shadow-sm hover:shadow-md"
            />
            <svg
              className="absolute left-5 top-1/2 transform -translate-y-1/2 w-6 h-6 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
        />
            </svg>
            {filters.search && (
              <button
                onClick={() => handleFilterChange('search', '')}
                className="absolute right-20 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
            <button
              onClick={() => fetchJobs(1)}
              className="absolute right-3 top-1/2 transform -translate-y-1/2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium transition-colors"
            >
              Search
            </button>
          </div>

          {/* Quick Filters */}
          <div className="flex items-center gap-2 mt-4 flex-wrap">
            {quickFilters.map((filter) => {
              const isActive = 
                (filter.id === 'remote' && filters.remote) ||
                (filter.id === 'fulltime' && filters.jobType === 'Full-time') ||
                (filter.id === 'senior' && filters.level === 'Senior') ||
                (filter.id === 'recent' && filters.datePosted === 'week');
              
              return (
                <button
                  key={filter.id}
                  onClick={() => handleQuickFilter(filter.id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-blue-100 text-blue-700 border-2 border-blue-300 shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200 border-2 border-transparent'
                  }`}
                >
                  <span>{filter.icon}</span>
                  <span>{filter.label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Filters Chips */}
          {activeFiltersCount > 0 && (
            <div className="flex items-center gap-2 mt-4 flex-wrap">
              <span className="text-sm text-gray-600 font-medium">Active filters:</span>
              {activeFilters.map((filter) => (
                <span
                  key={filter.key}
                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-700 rounded-full text-sm font-medium border border-blue-200"
                >
                  {filter.label}
                  <button
                    onClick={() => removeFilter(filter.key)}
                    className="hover:bg-blue-100 rounded-full p-0.5 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </span>
              ))}
              <button
                onClick={handleClearFilters}
                className="text-sm text-blue-600 hover:text-blue-700 font-medium ml-2"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex gap-6">
          {/* Enhanced Sidebar Filters */}
          <div className={`${showFilters ? 'block' : 'hidden'} w-72 flex-shrink-0`}>
            <div className="bg-white rounded-xl border border-gray-200 p-5 sticky top-28 shadow-sm">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-bold text-gray-900">Filters</h2>
                {activeFiltersCount > 0 && (
                  <button
                    onClick={handleClearFilters}
                    className="text-sm text-blue-600 hover:text-blue-700 font-semibold"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="space-y-5 max-h-[calc(100vh-200px)] overflow-y-auto pr-2">
                {/* Experience Level */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Experience Level
                  </label>
                  <div className="space-y-2">
                    {levels.map((level) => (
                      <label key={level} className="flex items-center cursor-pointer group">
                        <input
                          type="radio"
                          name="level"
                          value={level}
                          checked={filters.level === level}
                          onChange={(e) => handleFilterChange('level', e.target.value)}
                          className="w-4 h-4 text-blue-600 focus:ring-blue-500 border-gray-300"
                        />
                        <span className="ml-3 text-sm text-gray-700 group-hover:text-gray-900">{level}</span>
                      </label>
          ))}
                  </div>
                </div>

                {/* Job Type */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Job Type
                  </label>
                  <div className="space-y-2">
                    {jobTypes.map((type) => (
                      <label key={type} className="flex items-center cursor-pointer group">
                        <input
                          type="radio"
                          name="jobType"
                          value={type}
                          checked={filters.jobType === type}
                          onChange={(e) => handleFilterChange('jobType', e.target.value)}
                          className="w-4 h-4 text-blue-600 focus:ring-blue-500 border-gray-300"
                        />
                        <span className="ml-3 text-sm text-gray-700 group-hover:text-gray-900">{type}</span>
                      </label>
          ))}
                  </div>
                </div>

                {/* Location */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Location
                  </label>
                  <input
                    type="text"
                    name="location"
                    placeholder="City, state, or remote"
                    value={filters.location}
                    onChange={(e) => handleFilterChange('location', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  />
                </div>

                {/* Category */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Category
                  </label>
                  <select
                    name="category"
                    value={filters.category}
                    onChange={(e) => handleFilterChange('category', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  >
                    <option value="">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Advanced Filters Toggle */}
                <button
                  onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                  className="w-full flex items-center justify-between text-sm font-semibold text-gray-700 hover:text-gray-900 py-2"
                >
                  <span>Advanced Filters</span>
                  <svg
                    className={`w-5 h-5 transition-transform ${showAdvancedFilters ? 'rotate-180' : ''}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {/* Advanced Filters */}
                {showAdvancedFilters && (
                  <div className="space-y-5 pt-2 border-t border-gray-200">
                    {/* Remote Toggle */}
                    <div>
                      <label className="flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={filters.remote}
                          onChange={(e) => handleFilterChange('remote', e.target.checked)}
                          className="w-5 h-5 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                        />
                        <span className="ml-3 text-sm font-medium text-gray-700">Remote only</span>
                      </label>
                    </div>

                    {/* Salary Range */}
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Salary Range
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          placeholder="Min"
                          value={filters.salaryMin}
                          onChange={(e) => handleFilterChange('salaryMin', e.target.value)}
                          className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                        />
                        <input
                          type="number"
                          placeholder="Max"
                          value={filters.salaryMax}
                          onChange={(e) => handleFilterChange('salaryMax', e.target.value)}
                          className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                        />
                      </div>
                    </div>

                    {/* Date Posted */}
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Date Posted
                      </label>
                      <select
                        value={filters.datePosted || 'all'}
                        onChange={(e) => handleFilterChange('datePosted', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                      >
                        {datePostedOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
              </div>

                    {/* Company Size */}
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Company Size
                      </label>
                      <select
                        value={filters.companySize}
                        onChange={(e) => handleFilterChange('companySize', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                      >
                        <option value="">Any size</option>
                        {companySizes.map((size) => (
                          <option key={size} value={size}>
                            {size} employees
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

              {/* Results Count */}
                <div className="pt-4 border-t border-gray-200">
                <p className="text-sm text-gray-600">
                  {totalJobs > 0 ? (
                    <>
                        <span className="font-bold text-gray-900">{totalJobs.toLocaleString()}</span> jobs found
                    </>
                  ) : (
                    'No jobs found'
                  )}
                </p>
                </div>
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="flex-1 min-w-0">
            {/* Sort and Mobile Filter Toggle */}
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-4">
              <button
                onClick={() => setShowFilters(!showFilters)}
                  className="md:hidden flex items-center gap-2 px-4 py-2 border-2 border-gray-300 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                </svg>
                Filters
                {activeFiltersCount > 0 && (
                  <span className="bg-blue-600 text-white text-xs px-2 py-0.5 rounded-full">
                    {activeFiltersCount}
                  </span>
                )}
              </button>
                <div className="hidden md:flex items-center gap-2">
                  <span className="text-sm text-gray-600 font-medium">Sort by:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm font-medium text-gray-700"
                  >
                    <option value="relevance">Most Relevant</option>
                    <option value="date">Most Recent</option>
                    <option value="salary">Highest Salary</option>
                  </select>
                </div>
              </div>
              <button
                onClick={handleGenerateJobs}
                disabled={generatingJobs}
                className="md:hidden px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 disabled:from-gray-400 text-sm font-semibold"
              >
                {generatingJobs ? 'Scraping...' : '🔎 Scrape'}
              </button>
      </div>

      {/* Jobs List */}
      {loading ? (
              <div className="space-y-4">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="bg-white rounded-xl border border-gray-200 p-6 animate-pulse shadow-sm">
                    <div className="flex items-start gap-4">
                      <div className="w-14 h-14 bg-gray-200 rounded-xl"></div>
                      <div className="flex-1">
                        <div className="h-5 bg-gray-200 rounded w-3/4 mb-3"></div>
                        <div className="h-4 bg-gray-200 rounded w-1/2 mb-4"></div>
                        <div className="h-3 bg-gray-200 rounded w-full mb-2"></div>
                        <div className="h-3 bg-gray-200 rounded w-2/3"></div>
                      </div>
                    </div>
                  </div>
                ))}
        </div>
      ) : jobs.length === 0 ? (
              <div className="bg-white rounded-xl border border-gray-200 p-12 text-center shadow-sm">
                <svg
                  className="mx-auto h-16 w-16 text-gray-400 mb-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
                <h3 className="text-xl font-bold text-gray-900 mb-2">No jobs found</h3>
                <p className="text-gray-600 mb-6">Try adjusting your filters or search terms</p>
          <button
            onClick={handleGenerateJobs}
            disabled={generatingJobs}
                  className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white px-6 py-3 rounded-lg hover:from-purple-700 hover:to-indigo-700 disabled:from-gray-400 font-semibold shadow-md hover:shadow-lg transition-all"
          >
            {generatingJobs ? 'Scraping...' : 'Scrape Jobs Now'}
          </button>
        </div>
      ) : (
        <>
                <div className="space-y-4">
            {jobs.map((job) => (
              <div
                key={job._id}
                      className="bg-white rounded-xl border border-gray-200 p-6 hover:shadow-lg transition-all cursor-pointer group"
                      onClick={() => handleViewDetails(job)}
              >
                      <div className="flex items-start gap-4">
                        {/* Company Avatar */}
                        <div className="flex-shrink-0">
                          <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center text-white font-bold text-xl shadow-md group-hover:shadow-lg transition-shadow">
                            {job.company?.charAt(0)?.toUpperCase() || 'J'}
                          </div>
                  </div>

                        {/* Job Info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-4 mb-2">
                            <div className="flex-1">
                              <h3 className="text-xl font-bold text-gray-900 hover:text-blue-600 mb-1 group-hover:text-blue-600 transition-colors">
                                {job.title}
                              </h3>
                              <p className="text-base font-semibold text-gray-700 mb-3">{job.company}</p>
                              <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600 mb-3">
                                {job.location && (
                                  <span className="flex items-center gap-1.5">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                    </svg>
                                    {job.location}
                    </span>
                                )}
                                {job.createdAt && (
                                  <span className="flex items-center gap-1.5">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                    {formatDate(job.createdAt)}
                                  </span>
                                )}
                                {job.salary?.min && job.salary?.max && (
                                  <span className="flex items-center gap-1.5 text-green-600 font-semibold">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                    ${job.salary.min.toLocaleString()} - ${job.salary.max.toLocaleString()}
                    </span>
                                )}
                  </div>
                </div>

                            {/* Save Button */}
                            <button
                              onClick={(e) => toggleSaveJob(e, job._id)}
                              className="flex-shrink-0 p-2 rounded-lg hover:bg-gray-100 transition-colors"
                              title={savedJobs.has(job._id) ? 'Unsave job' : 'Save job'}
                            >
                              <svg
                                className={`w-6 h-6 transition-colors ${
                                  savedJobs.has(job._id)
                                    ? 'text-blue-600 fill-current'
                                    : 'text-gray-400 group-hover:text-gray-600'
                                }`}
                                fill={savedJobs.has(job._id) ? 'currentColor' : 'none'}
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
                                />
                              </svg>
                            </button>
                          </div>

                          {/* Description Preview */}
                          <p className="text-gray-700 text-sm mb-4 line-clamp-2 leading-relaxed">
                            {stripHTML(job.description)}
                          </p>

                          {/* Tags */}
                          <div className="flex flex-wrap items-center gap-2 mb-4">
                            {job.category && (
                              <span className="inline-flex items-center px-3 py-1 rounded-lg text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
                                {job.category}
                              </span>
                            )}
                            {job.level && (
                              <span className="inline-flex items-center px-3 py-1 rounded-lg text-xs font-semibold bg-green-100 text-green-800 border border-green-200">
                                {job.level}
                              </span>
                            )}
                            {job.skills?.slice(0, 3).map((skill) => (
                              <span
                                key={skill}
                                className="inline-flex items-center px-3 py-1 rounded-lg text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200"
                              >
                      {skill}
                    </span>
                  ))}
                            {job.skills?.length > 3 && (
                              <span className="text-xs text-gray-500 font-medium">
                                +{job.skills.length - 3} more
                      </span>
                    )}
                  </div>

                          {/* Action Buttons */}
                          <div className="flex items-center gap-4 pt-4 border-t border-gray-100">
                    <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleViewDetails(job);
                              }}
                              className="text-blue-600 hover:text-blue-700 font-semibold text-sm flex items-center gap-1.5 transition-colors"
                    >
                      View Details
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                              </svg>
                    </button>
                            <span className="text-gray-300">·</span>
                    <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAnalyzeJob({
                                  jobId: job._id,
                                  role: job.role || job.title,
                                  description: job.normalizedDescription || job.description,
                                  company: job.company,
                                });
                              }}
                              className="text-green-600 hover:text-green-700 font-semibold text-sm flex items-center gap-1.5 transition-colors"
                    >
                              Analyze with Resume
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                              </svg>
                    </button>
                          </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

                {/* Enhanced Pagination */}
                {totalPages > 1 && (
                  <div className="flex justify-center items-center gap-2 mt-8">
            <button
              onClick={() => fetchJobs(page - 1)}
              disabled={page === 1}
                      className="px-5 py-2.5 border-2 border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold text-gray-700 transition-colors flex items-center gap-2"
            >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                      </svg>
              Previous
            </button>
                    <div className="flex items-center gap-1">
                      {[...Array(Math.min(5, totalPages))].map((_, i) => {
                        let pageNum;
                        if (totalPages <= 5) {
                          pageNum = i + 1;
                        } else if (page <= 3) {
                          pageNum = i + 1;
                        } else if (page >= totalPages - 2) {
                          pageNum = totalPages - 4 + i;
                        } else {
                          pageNum = page - 2 + i;
                        }
                        return (
                          <button
                            key={pageNum}
                            onClick={() => fetchJobs(pageNum)}
                            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                              page === pageNum
                                ? 'bg-blue-600 text-white shadow-md'
                                : 'text-gray-700 hover:bg-gray-100 border border-gray-200'
                            }`}
                          >
                            {pageNum}
                          </button>
                        );
                      })}
                    </div>
            <button
              onClick={() => fetchJobs(page + 1)}
              disabled={page === totalPages}
                      className="px-5 py-2.5 border-2 border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold text-gray-700 transition-colors flex items-center gap-2"
            >
              Next
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
            </button>
          </div>
                )}
        </>
      )}
          </div>
        </div>
      </div>

      {/* Job Details Modal */}
      {showDetails && selectedJob && (
        <JobDetails
          job={selectedJob}
          onAnalyze={handleAnalyzeJob}
          onClose={() => setShowDetails(false)}
        />
      )}
    </div>
  );
};

export default BrowseJobs;
