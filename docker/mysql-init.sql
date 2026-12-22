-- Development only: lets the app user create the throwaway test_* databases used by pytest.
GRANT ALL PRIVILEGES ON `test\_%`.* TO 'jaivorg'@'%';
FLUSH PRIVILEGES;
