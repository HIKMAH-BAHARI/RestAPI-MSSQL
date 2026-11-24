const DashboardModel = require('../models/dashboard');

const summary = async (req, res) => {
  try {
    const dashboard = await DashboardModel.summary(req.reportPool);

    res.json({
      success: true,
      data: dashboard
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

module.exports = {
  summary
};
