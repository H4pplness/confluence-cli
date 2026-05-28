'use strict';

module.exports = {
  confluenceService: require('./services/confluenceService'),
  templateService:   require('./services/templateService'),
  configStore:       require('./utils/configStore'),
  templateStore:     require('./utils/templateStore'),
  auth:              require('./utils/auth'),
};
