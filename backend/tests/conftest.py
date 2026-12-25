def pytest_addoption(parser):
    parser.addoption(
        "--use-recorded-evidence", action="store_true", default=False,
        help="Explicitly validate existing real-run artifacts without new API calls; never a live rerun.",
    )
